import { fetchLiveAqiApi, searchLocationsApi } from './api.js';
import {
  AQI_CATEGORY_FALLBACK,
  AQI_ICON_GLYPHS,
  GEOCODE_DEBOUNCE_MS,
  MAX_AQI,
  MIN_AQI,
  MIN_CITY_QUERY_LENGTH,
} from './constants.js';

function getLocationElements() {
  return {
    cityInput: document.getElementById('city-input'),
    geocodeList: document.getElementById('geocode-results'),
    searchAqiBtn: document.getElementById('search-aqi-btn'),
    manualAqiToggle: document.getElementById('manual-aqi-toggle'),
    manualAqiPanel: document.getElementById('manual-aqi-panel'),
    manualAqiInput: document.getElementById('manual-aqi-input'),
    manualPm25Input: document.getElementById('manual-pm25-input'),
    applyManualAqiBtn: document.getElementById('apply-manual-aqi-btn'),
    aqiEmpty: document.getElementById('aqi-empty-state'),
    aqiLoading: document.getElementById('aqi-loading'),
    aqiError: document.getElementById('aqi-error-banner'),
    aqiCard: document.getElementById('aqi-card'),
    aqiBadge: document.getElementById('aqi-category-badge'),
    aqiIcon: document.getElementById('aqi-icon'),
    aqiCategoryLabel: document.getElementById('aqi-category-label'),
    aqiNumber: document.getElementById('aqi-number'),
    aqiLocationName: document.getElementById('aqi-location-name'),
    aqiMeaning: document.getElementById('aqi-meaning'),
    aqiPm25: document.getElementById('aqi-pm25'),
    aqiPm10: document.getElementById('aqi-pm10'),
    aqiSource: document.getElementById('aqi-source'),
  };
}

/**
 * Initializes location search, quick city chips, live AQI fetching, and manual AQI fallback.
 * @param {object} params
 * @param {object} params.appState
 * @param {Function} params.onAqiUpdated
 * @returns {{ renderAqiCard: Function, getCityInputValue: Function, getManualAqiValue: Function }}
 */
export function createLocationController({ appState, onAqiUpdated }) {
  const el = getLocationElements();
  let geocodeDebounceTimer = null;

  function getCategoryByAqi(aqiValue) {
    const list = appState.meta?.aqiCategories || AQI_CATEGORY_FALLBACK;
    const rounded = Math.max(0, Math.round(Number(aqiValue) || 0));
    return (
      list.find((c) => rounded >= c.min && (c.max === null || rounded <= c.max)) ||
      list[list.length - 1]
    );
  }

  function renderAqiCard({ city, aqi, pm25, pm10, category, source, cached }) {
    appState.city = city;
    appState.aqi = aqi;
    appState.pm25 = pm25;
    appState.pm10 = pm10;
    appState.categoryLabel = category.label;

    el.aqiEmpty.hidden = true;
    el.aqiLoading.hidden = true;
    el.aqiCard.hidden = false;

    el.aqiBadge.className = `aqi-badge aqi-${category.colorToken}`;
    el.aqiIcon.textContent = AQI_ICON_GLYPHS[category.icon] || '•';
    el.aqiCategoryLabel.textContent = category.label;
    el.aqiNumber.textContent = String(aqi);
    el.aqiLocationName.textContent = city;
    el.aqiMeaning.textContent = category.meaning;
    el.aqiPm25.textContent = pm25 !== null && pm25 !== undefined ? `${pm25} µg/m³` : 'Estimated';
    el.aqiPm10.textContent = pm10 !== null && pm10 !== undefined ? `${pm10} µg/m³` : 'N/A';
    el.aqiSource.textContent = cached ? `${source} (cached)` : source;

    if (onAqiUpdated) {
      onAqiUpdated();
    }
  }

  async function loadAqiForCoords(cityName, lat, lon) {
    el.aqiEmpty.hidden = true;
    el.aqiError.hidden = true;
    el.aqiLoading.hidden = false;
    el.aqiCard.hidden = true;

    try {
      const data = await fetchLiveAqiApi(lat, lon);
      renderAqiCard({
        city: cityName,
        aqi: data.aqi,
        pm25: data.pm25,
        pm10: data.pm10,
        category: data.category,
        source: data.source || 'Open-Meteo',
        cached: Boolean(data.cached),
      });
    } catch (error) {
      el.aqiLoading.hidden = true;
      el.aqiError.textContent =
        error.message || 'Live AQI could not be fetched. Please enter AQI manually below.';
      el.aqiError.hidden = false;
      el.manualAqiPanel.hidden = false;
    }
  }

  async function runGeocodeSearch(query) {
    if (query.trim().length < MIN_CITY_QUERY_LENGTH) {
      el.geocodeList.hidden = true;
      return;
    }
    try {
      const { results } = await searchLocationsApi(query.trim());
      el.geocodeList.replaceChildren();
      if (!results || results.length === 0) {
        el.geocodeList.hidden = true;
        return;
      }

      results.forEach((loc) => {
        const li = document.createElement('li');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'autocomplete-item';
        btn.setAttribute('role', 'option');
        btn.textContent = loc.displayName;
        btn.addEventListener('click', () => {
          el.cityInput.value = loc.displayName;
          appState.lat = loc.latitude;
          appState.lon = loc.longitude;
          el.geocodeList.hidden = true;
          loadAqiForCoords(loc.displayName, loc.latitude, loc.longitude);
        });
        li.appendChild(btn);
        el.geocodeList.appendChild(li);
      });
      el.geocodeList.hidden = false;
    } catch {
      el.geocodeList.hidden = true;
    }
  }

  function bindLocationEvents() {
    el.cityInput.addEventListener('input', () => {
      clearTimeout(geocodeDebounceTimer);
      geocodeDebounceTimer = setTimeout(() => {
        runGeocodeSearch(el.cityInput.value);
      }, GEOCODE_DEBOUNCE_MS);
    });

    el.searchAqiBtn.addEventListener('click', async () => {
      const query = el.cityInput.value.trim();
      if (query.length < MIN_CITY_QUERY_LENGTH) {
        el.aqiError.textContent = `Enter at least ${MIN_CITY_QUERY_LENGTH} characters for a city or area.`;
        el.aqiError.hidden = false;
        return;
      }
      try {
        const { results } = await searchLocationsApi(query);
        if (!results || results.length === 0) {
          el.aqiError.textContent =
            'Location not found. Try a nearby major city or enter AQI manually.';
          el.aqiError.hidden = false;
          el.manualAqiPanel.hidden = false;
          return;
        }
        const top = results[0];
        el.cityInput.value = top.displayName;
        el.geocodeList.hidden = true;
        await loadAqiForCoords(top.displayName, top.latitude, top.longitude);
      } catch (error) {
        el.aqiError.textContent = error.message || 'Location search failed. Enter AQI manually.';
        el.aqiError.hidden = false;
        el.manualAqiPanel.hidden = false;
      }
    });

    document.querySelectorAll('.quick-cities .chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const city = chip.dataset.city;
        const lat = Number(chip.dataset.lat);
        const lon = Number(chip.dataset.lon);
        el.cityInput.value = city;
        el.geocodeList.hidden = true;
        loadAqiForCoords(city, lat, lon);
      });
    });

    el.manualAqiToggle.addEventListener('click', () => {
      el.manualAqiPanel.hidden = !el.manualAqiPanel.hidden;
    });

    el.applyManualAqiBtn.addEventListener('click', () => {
      const manualAqi = Number(el.manualAqiInput.value);
      if (!Number.isFinite(manualAqi) || manualAqi < MIN_AQI || manualAqi > MAX_AQI) {
        el.aqiError.textContent = `Manual AQI must be between ${MIN_AQI} and ${MAX_AQI}.`;
        el.aqiError.hidden = false;
        return;
      }
      const rawPm25 = el.manualPm25Input.value.trim();
      const manualPm25 = rawPm25 ? Number(rawPm25) : null;
      const city = el.cityInput.value.trim() || appState.city;
      const category = getCategoryByAqi(manualAqi);
      el.aqiError.hidden = true;
      renderAqiCard({
        city,
        aqi: Math.round(manualAqi),
        pm25: Number.isFinite(manualPm25) ? manualPm25 : null,
        pm10: null,
        category,
        source: 'Manual entry',
        cached: false,
      });
    });
  }

  bindLocationEvents();

  return {
    renderAqiCard,
    getCityInputValue: () => el.cityInput.value.trim(),
    getManualAqiValue: () => Number(el.manualAqiInput.value),
  };
}
