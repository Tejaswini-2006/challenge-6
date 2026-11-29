const {
  DEFAULT_GEMINI_MODEL,
  FALLBACK_GEMINI_MODEL,
  GEMINI_API_BASE,
  GEMINI_GENERATION_CONFIG,
  GEMINI_TIMEOUT_MS,
  HTTP_STATUS,
} = require('../config/constants');
const { requireGeminiApiKey } = require('../config/env');
const {
  buildChatContents,
  buildPlanUserPrompt,
  getChatSystemPrompt,
  getPlanSystemPrompt,
} = require('../prompts/promptBuilder');
const { GEMINI_RESPONSE_SCHEMA, validatePlanOutput } = require('../schemas/planSchema');
const { AppError } = require('../utils/errors');
const { fetchWithRetry } = require('../utils/httpClient');

function resolveApiKey(deps = {}) {
  if (deps.apiKey !== undefined) {
    return requireGeminiApiKey({ GEMINI_API_KEY: deps.apiKey });
  }
  return requireGeminiApiKey(process.env);
}

async function callGeminiWithModelFallback({ model, apiKey, requestBody, fetchFn }) {
  const candidateModels =
    model === FALLBACK_GEMINI_MODEL ? [model] : [model, FALLBACK_GEMINI_MODEL];

  let lastResponse = null;
  for (let i = 0; i < candidateModels.length; i += 1) {
    const activeModel = candidateModels[i];
    const endpoint = `${GEMINI_API_BASE}/${encodeURIComponent(activeModel)}:generateContent`;
    const response = await fetchWithRetry(
      endpoint,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(requestBody),
      },
      {
        timeoutMs: GEMINI_TIMEOUT_MS,
        fetchFn,
      }
    );

    // Retry on fallback model only when primary model returns 404 (e.g. deprecated for new keys)
    if (
      response.ok ||
      response.status !== HTTP_STATUS.NOT_FOUND ||
      i === candidateModels.length - 1
    ) {
      return response;
    }
    lastResponse = response;
  }

  return lastResponse;
}

async function executeGeminiRequest({
  systemPrompt,
  contents,
  generationConfig,
  errorLabel,
  deps,
}) {
  const apiKey = resolveApiKey(deps);
  const model = deps.model ?? (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL);
  const fetchFn = deps.fetchFn ?? fetch;

  const requestBody = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents,
    generationConfig,
  };

  const response = await callGeminiWithModelFallback({
    model,
    apiKey,
    requestBody,
    fetchFn,
  });

  if (!response.ok) {
    await response.text().catch(() => '');
    const statusCode =
      response.status === HTTP_STATUS.TOO_MANY_REQUESTS
        ? HTTP_STATUS.TOO_MANY_REQUESTS
        : HTTP_STATUS.BAD_GATEWAY;
    throw new AppError(
      statusCode,
      `${errorLabel} (HTTP ${response.status}). Please try again shortly.`,
      { code: 'GEMINI_UPSTREAM_ERROR' }
    );
  }

  const payload = await response.json();
  return extractGeminiText(payload);
}

/**
 * Extracts text content from a Gemini generateContent JSON response.
 * @param {object} responseJson
 * @returns {string}
 */
function extractGeminiText(responseJson) {
  const candidates = Array.isArray(responseJson?.candidates) ? responseJson.candidates : [];
  if (candidates.length === 0) {
    throw new AppError(HTTP_STATUS.BAD_GATEWAY, 'Gemini returned no candidates.', {
      code: 'GEMINI_EMPTY_CANDIDATES',
    });
  }
  const parts = Array.isArray(candidates[0]?.content?.parts) ? candidates[0].content.parts : [];
  const text = parts
    .map((p) => (typeof p?.text === 'string' ? p.text : ''))
    .join('')
    .trim();
  if (!text) {
    throw new AppError(HTTP_STATUS.BAD_GATEWAY, 'Gemini returned an empty response.', {
      code: 'GEMINI_EMPTY_RESPONSE',
    });
  }
  return text;
}

/**
 * Parses Gemini JSON output safely, stripping accidental markdown fences if present.
 * @param {string} rawText
 * @returns {object}
 */
function parseModelJson(rawText) {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

/**
 * Calls Google Gemini to produce a schema-validated personalised clean-air plan.
 * @param {object} profile - Validated user profile
 * @param {object} aqiStatus - Evaluated AQI status & safe-mode info
 * @param {object} [deps={}]
 * @returns {Promise<object>}
 */
async function generateCleanAirPlan(profile, aqiStatus, deps = {}) {
  const rawText = await executeGeminiRequest({
    systemPrompt: getPlanSystemPrompt(),
    contents: [
      {
        role: 'user',
        parts: [{ text: buildPlanUserPrompt(profile, aqiStatus) }],
      },
    ],
    generationConfig: {
      temperature: GEMINI_GENERATION_CONFIG.PLAN_TEMPERATURE,
      topP: GEMINI_GENERATION_CONFIG.PLAN_TOP_P,
      responseMimeType: 'application/json',
      responseSchema: GEMINI_RESPONSE_SCHEMA,
    },
    errorLabel: 'AI service error',
    deps,
  });

  let parsed;
  try {
    parsed = parseModelJson(rawText);
  } catch {
    throw new AppError(
      HTTP_STATUS.BAD_GATEWAY,
      'AI returned unreadable JSON output. Please retry.',
      {
        code: 'GEMINI_INVALID_JSON',
      }
    );
  }

  // Server-enforced safety invariant: never allow model output to turn off Safe Mode when triggered
  if (aqiStatus.safeMode && typeof parsed.safe_mode_active === 'boolean') {
    parsed.safe_mode_active = true;
  }

  const validation = validatePlanOutput(parsed);
  if (!validation.valid) {
    throw new AppError(
      HTTP_STATUS.BAD_GATEWAY,
      'AI response failed safety schema validation. Please retry.',
      { code: 'GEMINI_SCHEMA_INVALID', details: validation.errors }
    );
  }

  return parsed;
}

/**
 * Generates a contextual follow-up chat reply using Gemini (last 6 conversation turns).
 * @param {object} chatRequest - Validated chat payload
 * @param {object} aqiStatus - Evaluated AQI status
 * @param {object} [deps={}]
 * @returns {Promise<{ reply: string }>}
 */
async function generateFollowUpReply(chatRequest, aqiStatus, deps = {}) {
  const reply = await executeGeminiRequest({
    systemPrompt: getChatSystemPrompt(chatRequest.language),
    contents: buildChatContents(chatRequest, aqiStatus),
    generationConfig: {
      temperature: GEMINI_GENERATION_CONFIG.CHAT_TEMPERATURE,
      maxOutputTokens: GEMINI_GENERATION_CONFIG.CHAT_MAX_OUTPUT_TOKENS,
    },
    errorLabel: 'AI chat service error',
    deps,
  });

  return { reply };
}

module.exports = {
  extractGeminiText,
  parseModelJson,
  generateCleanAirPlan,
  generateFollowUpReply,
};
