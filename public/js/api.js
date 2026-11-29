import { REQUEST_TIMEOUT_MS } from './constants.js';

async function requestJson(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || `Request failed (${response.status})`);
      error.status = response.status;
      error.payload = data;
      throw error;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches server metadata (categories, simulator actions, limits).
 * @returns {Promise<object>}
 */
export function fetchMeta() {
  return requestJson('/api/meta', { method: 'GET' });
}

/**
 * Searches matching locations via Open-Meteo geocoding proxy.
 * @param {string} query
 * @returns {Promise<{ results: Array<object>, cached: boolean }>}
 */
export function searchLocationsApi(query) {
  return requestJson(`/api/geocode?q=${encodeURIComponent(query)}`, { method: 'GET' });
}

/**
 * Fetches live AQI and particulate readings for coordinates.
 * @param {number} lat
 * @param {number} lon
 * @returns {Promise<object>}
 */
export function fetchLiveAqiApi(lat, lon) {
  return requestJson(`/api/aqi?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`, {
    method: 'GET',
  });
}

/**
 * Requests a personalised clean-air plan from Gemini via backend proxy.
 * @param {object} payload
 * @returns {Promise<object>}
 */
export function generatePlanApi(payload) {
  return requestJson('/api/plan', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Sends a follow-up question with up to 6 turns of chat history.
 * @param {object} payload
 * @returns {Promise<{ reply: string, safeMode: boolean }>}
 */
export function sendChatApi(payload) {
  return requestJson('/api/chat', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
