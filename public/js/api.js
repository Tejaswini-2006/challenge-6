const REQUEST_TIMEOUT_MS = 50000;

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

export function fetchMeta() {
  return requestJson('/api/meta', { method: 'GET' });
}

export function searchLocationsApi(query) {
  return requestJson(`/api/geocode?q=${encodeURIComponent(query)}`, { method: 'GET' });
}

export function fetchLiveAqiApi(lat, lon) {
  return requestJson(`/api/aqi?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`, {
    method: 'GET',
  });
}

export function generatePlanApi(payload) {
  return requestJson('/api/plan', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function calculateImpactApi(payload) {
  return requestJson('/api/impact', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function sendChatApi(payload) {
  return requestJson('/api/chat', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
