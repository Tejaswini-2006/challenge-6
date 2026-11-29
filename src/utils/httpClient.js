const {
  API_TIMEOUT_MS,
  HTTP_STATUS,
  MAX_RETRIES,
  RETRY_BASE_DELAY_MS,
} = require('../config/constants');

const RETRYABLE_STATUS_CODES = new Set([
  HTTP_STATUS.REQUEST_TIMEOUT,
  HTTP_STATUS.TOO_MANY_REQUESTS,
  HTTP_STATUS.INTERNAL_ERROR,
  HTTP_STATUS.BAD_GATEWAY,
  HTTP_STATUS.SERVICE_UNAVAILABLE,
  HTTP_STATUS.GATEWAY_TIMEOUT,
]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Performs an HTTP fetch with AbortController timeout and exponential backoff retries.
 * @param {string} url
 * @param {RequestInit} [options={}]
 * @param {object} [config={}]
 * @param {number} [config.timeoutMs=API_TIMEOUT_MS]
 * @param {number} [config.maxRetries=MAX_RETRIES]
 * @param {number} [config.baseDelayMs=RETRY_BASE_DELAY_MS]
 * @param {typeof fetch} [config.fetchFn=fetch]
 * @returns {Promise<Response>}
 */
async function fetchWithRetry(url, options = {}, config = {}) {
  const {
    timeoutMs = API_TIMEOUT_MS,
    maxRetries = MAX_RETRIES,
    baseDelayMs = RETRY_BASE_DELAY_MS,
    fetchFn = fetch,
  } = config;

  let lastError;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('Request timed out')), timeoutMs);

    try {
      const response = await fetchFn(url, {
        ...options,
        signal: controller.signal,
      });

      clearTimeout(timer);

      if (response.ok || !RETRYABLE_STATUS_CODES.has(response.status) || attempt === maxRetries) {
        return response;
      }

      lastError = new Error(`Upstream returned HTTP ${response.status}`);
    } catch (error) {
      clearTimeout(timer);
      lastError = error;
      if (attempt === maxRetries) {
        throw lastError;
      }
    }

    const backoffMs = baseDelayMs * Math.pow(2, attempt);
    await sleep(backoffMs);
  }

  throw lastError || new Error('Upstream request failed');
}

module.exports = { fetchWithRetry };
