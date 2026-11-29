const {
  DEFAULT_GEMINI_MODEL,
  FALLBACK_GEMINI_MODEL,
  GEMINI_API_BASE,
  GEMINI_TIMEOUT_MS,
} = require('../config/constants');
const {
  buildChatContents,
  buildPlanUserPrompt,
  getChatSystemPrompt,
  getPlanSystemPrompt,
} = require('../prompts/promptBuilder');
const { GEMINI_RESPONSE_SCHEMA, validatePlanOutput } = require('../schemas/planSchema');
const { fetchWithRetry } = require('../utils/httpClient');

function getGeminiApiKey(deps = {}) {
  const apiKey = deps.apiKey !== undefined ? deps.apiKey : process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    const err = new Error(
      'GEMINI_API_KEY is not configured on the server. Set GEMINI_API_KEY in your environment variables.'
    );
    err.statusCode = 503;
    throw err;
  }
  return apiKey;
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

    if (response.ok || response.status !== 404 || i === candidateModels.length - 1) {
      return response;
    }
    lastResponse = response;
  }

  return lastResponse;
}

function extractGeminiText(responseJson) {
  const candidates = Array.isArray(responseJson?.candidates) ? responseJson.candidates : [];
  if (candidates.length === 0) {
    throw new Error('Gemini returned no candidates.');
  }
  const parts = Array.isArray(candidates[0]?.content?.parts) ? candidates[0].content.parts : [];
  const text = parts
    .map((p) => (typeof p?.text === 'string' ? p.text : ''))
    .join('')
    .trim();
  if (!text) {
    throw new Error('Gemini returned an empty response.');
  }
  return text;
}

function parseModelJson(rawText) {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

async function generateCleanAirPlan(profile, aqiStatus, deps = {}) {
  const apiKey = getGeminiApiKey(deps);
  const model = deps.model ?? (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL);
  const fetchFn = deps.fetchFn ?? fetch;

  const requestBody = {
    systemInstruction: {
      parts: [{ text: getPlanSystemPrompt() }],
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: buildPlanUserPrompt(profile, aqiStatus) }],
      },
    ],
    generationConfig: {
      temperature: 0.25,
      topP: 0.9,
      responseMimeType: 'application/json',
      responseSchema: GEMINI_RESPONSE_SCHEMA,
    },
  };

  const response = await callGeminiWithModelFallback({
    model,
    apiKey,
    requestBody,
    fetchFn,
  });

  if (!response.ok) {
    const errorDetail = await response.text().catch(() => '');
    const err = new Error(`AI service error (HTTP ${response.status}). Please try again shortly.`);
    err.statusCode = response.status === 429 ? 429 : 502;
    err.detail = errorDetail.slice(0, 200);
    throw err;
  }

  const payload = await response.json();
  const rawText = extractGeminiText(payload);

  let parsed;
  try {
    parsed = parseModelJson(rawText);
  } catch {
    const err = new Error('AI returned unreadable JSON output. Please retry.');
    err.statusCode = 502;
    throw err;
  }

  if (aqiStatus.safeMode && typeof parsed.safe_mode_active === 'boolean') {
    parsed.safe_mode_active = true;
  }

  const validation = validatePlanOutput(parsed);
  if (!validation.valid) {
    const err = new Error('AI response failed safety schema validation. Please retry.');
    err.statusCode = 502;
    err.validationErrors = validation.errors;
    throw err;
  }

  return parsed;
}

async function generateFollowUpReply(chatRequest, aqiStatus, deps = {}) {
  const apiKey = getGeminiApiKey(deps);
  const model = deps.model ?? (process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL);
  const fetchFn = deps.fetchFn ?? fetch;

  const requestBody = {
    systemInstruction: {
      parts: [{ text: getChatSystemPrompt(chatRequest.language) }],
    },
    contents: buildChatContents(chatRequest, aqiStatus),
    generationConfig: {
      temperature: 0.35,
      maxOutputTokens: 600,
    },
  };

  const response = await callGeminiWithModelFallback({
    model,
    apiKey,
    requestBody,
    fetchFn,
  });

  if (!response.ok) {
    const err = new Error(
      `AI chat service error (HTTP ${response.status}). Please try again shortly.`
    );
    err.statusCode = response.status === 429 ? 429 : 502;
    throw err;
  }

  const payload = await response.json();
  const reply = extractGeminiText(payload);
  return { reply };
}

module.exports = {
  extractGeminiText,
  parseModelJson,
  generateCleanAirPlan,
  generateFollowUpReply,
};
