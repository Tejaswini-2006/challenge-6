import {
  DEFAULT_CACHE_TTL_MS,
  OPEN_METEO_AQI_URL,
  OPEN_METEO_GEOCODE_URL,
} from '../config/constants.js';
import { TtlCache } from '../utils/cache.js';
import { fetchWithRetry } from '../utils/httpClient.js';
import { categorizeAqi } from './aqiService.js';

const defaultCacheTtl = Number(process.env.CACHE_TTL_MS) || DEFAULT_CACHE_TTL_MS;
const defaultGeocodeCache = new TtlCache(defaultCacheTtl);
const defaultAqiCache = new TtlCache(defaultCacheTtl);

/**
 * Searches Open-Meteo geocoding API for matching cities/areas, prioritizing Indian locations.
 * @param {string} query
 * @param {object} [deps={}]
 * @returns {Promise<{ results: Array<object>, cached: boolean }>}
 */
export async function searchLocations(query, deps = {}) {
  const { fetchFn = fetch, cache = defaultGeocodeCache } = deps;
  const normalizedKey = `geo:${query.toLowerCase()}`;
  const cached = cache.get(normalizedKey);
  if (cached) {
    return { results: cached, cached: true };
  }

  const url = new URL(OPEN_METEO_GEOCODE_URL);
  url.searchParams.set('name', query);
  url.searchParams.set('count', '8');
  url.searchParams.set('language', 'en');
  url.searchParams.set('format', 'json');

  const response = await fetchWithRetry(url.toString(), { method: 'GET' }, { fetchFn });
  if (!response.ok) {
    throw new Error(`Geocoding service unavailable (HTTP ${response.status})`);
  }

  const payload = await response.json();
  const rawResults = Array.isArray(payload.results) ? payload.results : [];

  const mapped = rawResults.map((item) => ({
    id: item.id,
    name: item.name,
    admin1: item.admin1 || '',
    country: item.country || '',
    countryCode: item.country_code || '',
    latitude: item.latitude,
    longitude: item.longitude,
    displayName: [item.name, item.admin1, item.country].filter(Boolean).join(', '),
  }));

  // Prioritize Indian locations first while keeping relative relevance order
  mapped.sort((a, b) => {
    const aIsIn = a.countryCode === 'IN' ? 0 : 1;
    const bIsIn = b.countryCode === 'IN' ? 0 : 1;
    return aIsIn - bIsIn;
  });

  const finalResults = mapped.slice(0, 5);
  cache.set(normalizedKey, finalResults);
  return { results: finalResults, cached: false };
}

/**
 * Fetches live AQI, PM2.5, and PM10 from Open-Meteo Air Quality API with 15-min caching.
 * Returns a structured fallback signal if the API is unreachable or returns invalid readings.
 * @param {number} latitude
 * @param {number} longitude
 * @param {object} [deps={}]
 * @returns {Promise<object>}
 */
export async function fetchLiveAqi(latitude, longitude, deps = {}) {
  const { fetchFn = fetch, cache = defaultAqiCache } = deps;
  const roundedLat = Math.round(latitude * 100) / 100;
  const roundedLon = Math.round(longitude * 100) / 100;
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
      return {
        fallbackRequired: true,
        cached: false,
        error: `Live AQI service returned HTTP ${response.status}. Please enter your local AQI manually.`,
      };
    }

    const payload = await response.json();
    const current = payload && payload.current ? payload.current : null;
    if (!current || !Number.isFinite(Number(current.us_aqi))) {
      return {
        fallbackRequired: true,
        cached: false,
        error: 'Live AQI reading was unavailable for this location. Please enter AQI manually.',
      };
    }

    const aqi = Math.max(0, Math.round(Number(current.us_aqi)));
    const pm25 = Number.isFinite(Number(current.pm2_5))
      ? Math.round(Number(current.pm2_5) * 10) / 10
      : null;
    const pm10 = Number.isFinite(Number(current.pm10))
      ? Math.round(Number(current.pm10) * 10) / 10
      : null;
    const no2 = Number.isFinite(Number(current.nitrogen_dioxide))
      ? Math.round(Number(current.nitrogen_dioxide) * 10) / 10
      : null;
    const ozone = Number.isFinite(Number(current.ozone))
      ? Math.round(Number(current.ozone) * 10) / 10
      : null;

    const category = categorizeAqi(aqi);
    const result = {
      fallbackRequired: false,
      aqi,
      pm25,
      pm10,
      no2,
      ozone,
      category,
      observedAt: current.time || new Date().toISOString(),
      source: 'Open-Meteo Air Quality API',
    };

    cache.set(cacheKey, result);
    return { ...result, cached: false };
  } catch {
    return {
      fallbackRequired: true,
      cached: false,
      error:
        'Could not reach the live AQI service right now. You can enter a local AQI value manually below.',
    };
  }
}
