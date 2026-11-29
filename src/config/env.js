const {
  AI_RATE_LIMIT_DEFAULT,
  AI_RATE_LIMIT_MAX,
  AI_RATE_LIMIT_MIN,
  ALLOWED_NODE_ENVS,
  DEFAULT_CACHE_TTL_MS,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_PORT,
  DEFAULT_RATE_LIMIT_WINDOW_MS,
  GENERAL_RATE_LIMIT_DEFAULT,
  HTTP_STATUS,
  MAX_PORT,
  MIN_PORT,
  PLACEHOLDER_GEMINI_KEY,
} = require('./constants');
const { AppError } = require('../utils/errors');

function parsePositiveInt(
  rawValue,
  name,
  fallback,
  { min = 1, max = Number.MAX_SAFE_INTEGER } = {}
) {
  if (rawValue === undefined || rawValue === '') {
    return fallback;
  }
  const parsed = Number(rawValue);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(
      `Invalid environment variable ${name}: expected integer between ${min} and ${max}.`
    );
  }
  return parsed;
}

function parseCorsOrigins(rawOrigins) {
  if (!rawOrigins) {
    return [];
  }
  return rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
    .map((origin) => {
      try {
        return new URL(origin).origin;
      } catch {
        throw new Error(`Invalid environment variable CORS_ORIGINS entry: "${origin}".`);
      }
    });
}

/**
 * Validates and normalises all server environment variables in one place.
 * Note: Missing GEMINI_API_KEY is non-fatal at startup so Vercel deployments can still
 * serve static assets and /api/health, returning a clear 503 JSON error on AI calls.
 * @param {NodeJS.ProcessEnv} [env=process.env]
 * @returns {{
 *   port: number,
 *   nodeEnv: string,
 *   isProduction: boolean,
 *   isVercel: boolean,
 *   geminiApiKey: string,
 *   isGeminiConfigured: boolean,
 *   geminiModel: string,
 *   corsOrigins: string[],
 *   cacheTtlMs: number,
 *   rateLimitWindowMs: number,
 *   rateLimitMaxRequests: number,
 *   aiRateLimitMax: number
 * }}
 */
function loadAndValidateEnv(env = process.env) {
  const port = parsePositiveInt(env.PORT, 'PORT', DEFAULT_PORT, { min: MIN_PORT, max: MAX_PORT });
  const nodeEnv = env.NODE_ENV || 'development';
  if (!ALLOWED_NODE_ENVS.includes(nodeEnv)) {
    throw new Error(
      `Invalid environment variable NODE_ENV: "${nodeEnv}". Expected one of ${ALLOWED_NODE_ENVS.join(', ')}.`
    );
  }

  const rawKey = typeof env.GEMINI_API_KEY === 'string' ? env.GEMINI_API_KEY.trim() : '';
  const isGeminiConfigured = Boolean(rawKey && rawKey !== PLACEHOLDER_GEMINI_KEY);
  const geminiModel = (env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim();
  if (!geminiModel) {
    throw new Error('Invalid environment variable GEMINI_MODEL: must be a non-empty string.');
  }

  const cacheTtlMs = parsePositiveInt(env.CACHE_TTL_MS, 'CACHE_TTL_MS', DEFAULT_CACHE_TTL_MS);
  const rateLimitWindowMs = parsePositiveInt(
    env.RATE_LIMIT_WINDOW_MS,
    'RATE_LIMIT_WINDOW_MS',
    DEFAULT_RATE_LIMIT_WINDOW_MS
  );
  const rateLimitMaxRequests = parsePositiveInt(
    env.RATE_LIMIT_MAX_REQUESTS,
    'RATE_LIMIT_MAX_REQUESTS',
    GENERAL_RATE_LIMIT_DEFAULT
  );
  const aiRateLimitMax = Math.max(
    AI_RATE_LIMIT_MIN,
    Math.min(
      AI_RATE_LIMIT_MAX,
      env.RATE_LIMIT_MAX_REQUESTS ? rateLimitMaxRequests : AI_RATE_LIMIT_DEFAULT
    )
  );

  return {
    port,
    nodeEnv,
    isProduction: nodeEnv === 'production',
    isVercel: Boolean(env.VERCEL),
    geminiApiKey: rawKey,
    isGeminiConfigured,
    geminiModel,
    corsOrigins: parseCorsOrigins(env.CORS_ORIGINS),
    cacheTtlMs,
    rateLimitWindowMs,
    rateLimitMaxRequests,
    aiRateLimitMax,
  };
}

/**
 * Ensures GEMINI_API_KEY is present before making an AI call; throws a clear 503 AppError if missing.
 * @param {NodeJS.ProcessEnv} [env=process.env]
 * @returns {string}
 */
function requireGeminiApiKey(env = process.env) {
  const apiKey = typeof env.GEMINI_API_KEY === 'string' ? env.GEMINI_API_KEY.trim() : '';
  if (!apiKey || apiKey === PLACEHOLDER_GEMINI_KEY) {
    throw new AppError(
      HTTP_STATUS.SERVICE_UNAVAILABLE,
      'GEMINI_API_KEY is not configured on the server. Set GEMINI_API_KEY in your environment variables.',
      { code: 'MISSING_GEMINI_API_KEY' }
    );
  }
  return apiKey;
}

module.exports = {
  loadAndValidateEnv,
  requireGeminiApiKey,
};
