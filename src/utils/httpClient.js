const { API_TIMEOUT_MS, MAX_RETRIES, RETRY_BASE_DELAY_MS } = require('../config/constants');

const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Performs an HTTP fetch with AbortController timeout and exponential backoff retries.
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
