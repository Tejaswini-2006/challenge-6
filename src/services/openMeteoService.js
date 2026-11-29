const {
  COORD_CACHE_PRECISION,
  DEFAULT_CACHE_TTL_MS,
  GEOCODE_FETCH_COUNT,
  GEOCODE_MAX_RESULTS,
  HTTP_STATUS,
  OPEN_METEO_AQI_URL,
  OPEN_METEO_GEOCODE_URL,
} = require('../config/constants');
const { TtlCache } = require('../utils/cache');
const { AppError } = require('../utils/errors');
const { fetchWithRetry } = require('../utils/httpClient');
const { roundOneDecimalOrNull } = require('../utils/number');
const { categorizeAqi } = require('./aqiService');

const defaultCacheTtl = Number(process.env.CACHE_TTL_MS) || DEFAULT_CACHE_TTL_MS;
const defaultGeocodeCache = new TtlCache(defaultCacheTtl);
const defaultAqiCache = new TtlCache(defaultCacheTtl);

function mapLocationResult(item) {
  return {
    id: item.id,
    name: item.name,
    admin1: item.admin1 || '',
    country: item.country || '',
    countryCode: item.country_code || '',
    latitude: item.latitude,
    longitude: item.longitude,
    displayName: [item.name, item.admin1, item.country].filter(Boolean).join(', '),
  };
}

function buildFallbackResponse(errorMessage) {
  return {
    fallbackRequired: true,
    cached: false,
    error: errorMessage,
  };
}

function buildAqiResult(current) {
  const aqi = Math.max(0, Math.round(Number(current.us_aqi)));
  return {
    fallbackRequired: false,
    aqi,
    pm25: roundOneDecimalOrNull(current.pm2_5),
    pm10: roundOneDecimalOrNull(current.pm10),
    no2: roundOneDecimalOrNull(current.nitrogen_dioxide),
    ozone: roundOneDecimalOrNull(current.ozone),
    category: categorizeAqi(aqi),
    observedAt: current.time || new Date().toISOString(),
    source: 'Open-Meteo Air Quality API',
  };
}

/**
 * Searches Open-Meteo geocoding API for matching cities/areas, prioritizing Indian locations.
 * @param {string} query
 * @param {object} [deps={}]
 * @param {typeof fetch} [deps.fetchFn=fetch]
 * @param {TtlCache} [deps.cache]
 * @returns {Promise<{ results: Array<object>, cached: boolean }>}
 */
async function searchLocations(query, deps = {}) {
  const { fetchFn = fetch, cache = defaultGeocodeCache } = deps;
  const normalizedKey = `geo:${query.toLowerCase()}`;
  const cached = cache.get(normalizedKey);
  if (cached) {
    return { results: cached, cached: true };
  }

  const url = new URL(OPEN_METEO_GEOCODE_URL);
  url.searchParams.set('name', query);
  url.searchParams.set('count', String(GEOCODE_FETCH_COUNT));
  url.searchParams.set('language', 'en');
  url.searchParams.set('format', 'json');

  const response = await fetchWithRetry(url.toString(), { method: 'GET' }, { fetchFn });
  if (!response.ok) {
    throw new AppError(
      HTTP_STATUS.BAD_GATEWAY,
      `Geocoding service unavailable (HTTP ${response.status}).`,
      { code: 'GEOCODING_UNAVAILABLE' }
    );
  }

  const payload = await response.json();
  const rawResults = Array.isArray(payload.results) ? payload.results : [];
  const mapped = rawResults.map(mapLocationResult);

  // Prioritize Indian cities first while preserving Open-Meteo relevance order within each group
  mapped.sort((a, b) => (a.countryCode === 'IN' ? 0 : 1) - (b.countryCode === 'IN' ? 0 : 1));

  const finalResults = mapped.slice(0, GEOCODE_MAX_RESULTS);
  cache.set(normalizedKey, finalResults);
  return { results: finalResults, cached: false };
}

/**
 * Fetches live AQI, PM2.5, and PM10 from Open-Meteo Air Quality API with 15-min caching.
 * Returns `{ fallbackRequired: true, error }` instead of throwing so the UI activates manual AQI input.
 * @param {number} latitude
 * @param {number} longitude
 * @param {object} [deps={}]
 * @param {typeof fetch} [deps.fetchFn=fetch]
 * @param {TtlCache} [deps.cache]
 * @returns {Promise<object>}
 */
async function fetchLiveAqi(latitude, longitude, deps = {}) {
  const { fetchFn = fetch, cache = defaultAqiCache } = deps;
  const roundedLat = Math.round(latitude * COORD_CACHE_PRECISION) / COORD_CACHE_PRECISION;
  const roundedLon = Math.round(longitude * COORD_CACHE_PRECISION) / COORD_CACHE_PRECISION;
  const cacheKey = `aqi:${roundedLat},${roundedLon}`;

  const cached = cache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const url = new URL(OPEN_METEO_AQI_URL);
  url.searchParams.set('latitude', String(latitude));
  url.searchParams.set('longitude', String(longitude));
  url.searchParams.set('current', 'us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone');
  url.searchParams.set('timezone', 'auto');

  try {
    const response = await fetchWithRetry(url.toString(), { method: 'GET' }, { fetchFn });
    if (!response.ok) {
      return buildFallbackResponse(
        `Live AQI service returned HTTP ${response.status}. Please enter your local AQI manually.`
      );
    }

    const payload = await response.json();
    const current = payload && payload.current ? payload.current : null;
    if (!current || !Number.isFinite(Number(current.us_aqi))) {
      return buildFallbackResponse(
        'Live AQI reading was unavailable for this location. Please enter AQI manually.'
      );
    }

    const result = buildAqiResult(current);
    cache.set(cacheKey, result);
    return { ...result, cached: false };
  } catch {
    return buildFallbackResponse(
      'Could not reach the live AQI service right now. You can enter a local AQI value manually below.'
    );
  }
}

module.exports = {
  searchLocations,
  fetchLiveAqi,
};
