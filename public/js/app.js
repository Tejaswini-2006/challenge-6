import { fetchLiveAqiApi, fetchMeta, generatePlanApi, searchLocationsApi } from './api.js';
import { applyUiLanguage } from './i18n.js';

const AQI_CATEGORY_FALLBACK = [
  {
    key: 'good',
    label: 'Good',
    min: 0,
    max: 50,
    icon: 'leaf',
    colorToken: 'good',
    meaning: 'Air is clean with minimal health risk.',
  },
  {
    key: 'moderate',
    label: 'Moderate',
    min: 51,
    max: 100,
    icon: 'cloud',
    colorToken: 'moderate',
    meaning: 'Acceptable air quality; sensitive people may feel mild irritation.',
  },
  {
    key: 'sensitive',
    label: 'Unhealthy for Sensitive Groups',
    min: 101,
    max: 150,
    icon: 'alert',
    colorToken: 'sensitive',
    meaning: 'Kids, elderly, and asthma-prone people should cut heavy outdoor exertion.',
  },
  {
    key: 'unhealthy',
    label: 'Unhealthy',
    min: 151,
    max: 200,
    icon: 'shield',
    colorToken: 'unhealthy',
    meaning: 'Cut outdoor exercise and wear a mask outdoors.',
  },
  {
    key: 'very_unhealthy',
    label: 'Very Unhealthy',
    min: 201,
    max: 300,
    icon: 'octagon',
    colorToken: 'very-unhealthy',
    meaning: 'High health alert. Keep windows shut during peak smog.',
  },
  {
    key: 'hazardous',
    label: 'Hazardous',
    min: 301,
    max: Infinity,
    icon: 'skull',
    colorToken: 'hazardous',
    meaning: 'Severe smog emergency. Stay indoors and use a fitted N95 outdoors.',
  },
];

const AQI_ICON_GLYPHS = {
  leaf: '🌿',
  'cloud-sun': '⛅',
  cloud: '⛅',
  'alert-triangle': '⚠️',
  alert: '⚠️',
  'shield-alert': '🛡️',
  shield: '🛡️',
  'octagon-alert': '🛑',
  octagon: '🛑',
  skull: '🚨',
};

const appState = {
  city: 'New Delhi',
  lat: 28.6139,
  lon: 77.209,
  aqi: null,
  pm25: null,
  pm10: null,
  categoryLabel: 'Moderate',
  language: 'en',
  latestPlan: null,
  meta: null,
};

let simulatorController = null;
let chatInitialized = false;
let geocodeDebounceTimer = null;

const el = {
  languageSelect: document.getElementById('language-select'),
  themeToggle: document.getElementById('theme-toggle'),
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
  profileForm: document.getElementById('profile-form'),
  formError: document.getElementById('form-error'),
  generateBtn: document.getElementById('generate-plan-btn'),
  planEmpty: document.getElementById('plan-empty-state'),
  planLoading: document.getElementById('plan-loading'),
  planError: document.getElementById('plan-error-banner'),
  planContent: document.getElementById('plan-content'),
  planExportActions: document.getElementById('plan-export-actions'),
  printBtn: document.getElementById('print-plan-btn'),
  shareBtn: document.getElementById('share-plan-btn'),
  safeModeBanner: document.getElementById('safe-mode-banner'),
  refusalBanner: document.getElementById('refusal-banner'),
  planBody: document.getElementById('plan-body'),
  top3List: document.getElementById('top3-list'),
  bestWindow: document.getElementById('best-window-text'),
  worstWindow: document.getElementById('worst-window-text'),
  routineList: document.getElementById('routine-list'),
  ventilationText: document.getElementById('ventilation-text'),
  plantsText: document.getElementById('plants-text'),
  indoorList: document.getElementById('indoor-list'),
  sustainableList: document.getElementById('sustainable-list'),
  communityList: document.getElementById('community-list'),
  planDisclaimer: document.getElementById('plan-medical-disclaimer'),
  printMetaLine: document.getElementById('print-meta-line'),
  toast: document.getElementById('toast-region'),
};

function showToast(message) {
  el.toast.textContent = message;
  el.toast.hidden = false;
  setTimeout(() => {
    el.toast.hidden = true;
  }, 3200);
}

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

  if (simulatorController) {
    simulatorController.recalculate();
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
  if (query.trim().length < 2) {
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

function buildImpactBox(explainer) {
  const box = document.createElement('div');
  box.className = 'impact-box';

  const rows = [
    ['Why it works:', explainer.why_it_works],
    ['PM2.5 exposure cut:', explainer.estimated_pm2_5_exposure_reduction_percent],
    ['Emissions / CO₂:', explainer.co2_or_emission_effect],
    ['Key assumption:', explainer.assumption],
  ];

  rows.forEach(([label, val]) => {
    const p = document.createElement('p');
    p.className = 'impact-row';
    const strong = document.createElement('strong');
    strong.textContent = `${label} `;
    p.append(strong, document.createTextNode(val || ''));
    box.appendChild(p);
  });

  const confP = document.createElement('p');
  confP.className = 'impact-row';
  const confLabel = document.createElement('strong');
  confLabel.textContent = 'Confidence: ';
  const badge = document.createElement('span');
  badge.className = 'confidence-badge';
  badge.textContent = explainer.confidence || 'medium';
  confP.append(confLabel, badge);
  box.appendChild(confP);

  return box;
}

function buildRecommendationCard(item, tagText) {
  const article = document.createElement('article');
  article.className = 'rec-card';

  const header = document.createElement('div');
  header.className = 'rec-card-header';

  const title = document.createElement('h4');
  title.className = 'rec-title';
  title.textContent = item.title;
  header.appendChild(title);

  if (tagText) {
    const tag = document.createElement('span');
    tag.className = 'rec-tag';
    tag.textContent = tagText;
    header.appendChild(tag);
  }

  const action = document.createElement('p');
  action.className = 'rec-action';
  action.textContent = item.action;

  article.append(header, action, buildImpactBox(item.impact_explainer));
  return article;
}

function renderPlan(plan) {
  appState.latestPlan = plan;
  el.planEmpty.hidden = true;
  el.planLoading.hidden = true;
  el.planError.hidden = true;
  el.planContent.hidden = false;

  el.printMetaLine.textContent = `${appState.city} • AQI ${appState.aqi} (${appState.categoryLabel}) • Generated ${new Date().toLocaleDateString()}`;

  if (plan.safe_mode_active) {
    el.safeModeBanner.textContent =
      plan.safe_mode_banner ||
      'SAFE MODE ACTIVE: High pollution or vulnerable family members detected. Lead with indoor protection and fitted N95 masks.';
    el.safeModeBanner.hidden = false;
  } else {
    el.safeModeBanner.hidden = true;
  }

  if (plan.is_refusal) {
    el.refusalBanner.textContent = plan.refusal_message;
    el.refusalBanner.hidden = false;
    el.planBody.hidden = true;
    el.planExportActions.hidden = true;
    el.planDisclaimer.textContent = plan.medical_disclaimer;
    return;
  }

  el.refusalBanner.hidden = true;
  el.planBody.hidden = false;
  el.planExportActions.hidden = false;

  el.top3List.replaceChildren(
    ...plan.priority_top_3.map((item) => buildRecommendationCard(item, item.urgency))
  );

  el.bestWindow.textContent = plan.morning_evening_routine.best_outdoor_window;
  el.worstWindow.textContent = plan.morning_evening_routine.worst_outdoor_window;
  el.routineList.replaceChildren(
    ...plan.morning_evening_routine.slots.map((item) =>
      buildRecommendationCard(item, item.time_window)
    )
  );

  el.ventilationText.textContent = plan.indoor_air_hacks.ventilation_guidance;
  el.plantsText.textContent = plan.indoor_air_hacks.plants_reality_check;
  el.indoorList.replaceChildren(
    ...plan.indoor_air_hacks.items.map((item) =>
      buildRecommendationCard(
        item,
        `${item.category.replace(/_/g, ' ')} • ${item.estimated_cost_inr}`
      )
    )
  );

  el.sustainableList.replaceChildren(
    ...plan.sustainable_alternatives.map((item) =>
      buildRecommendationCard(item, item.domain.replace(/_/g, ' '))
    )
  );

  el.communityList.replaceChildren(
    ...plan.community_actions.map((item) => buildRecommendationCard(item, item.scale))
  );

  el.planDisclaimer.textContent = plan.medical_disclaimer;
}

function getFormProfile() {
  const checkedMembers = Array.from(
    el.profileForm.querySelectorAll('input[name="householdMembers"]:checked')
  ).map((input) => input.value);

  return {
    city: el.cityInput.value.trim() || appState.city,
    aqi: appState.aqi !== null ? appState.aqi : Number(el.manualAqiInput.value) || 180,
    pm25: appState.pm25,
    pm10: appState.pm10,
    householdMembers: checkedMembers,
    commuteMode: document.getElementById('commute-select').value,
    cookingFuel: document.getElementById('cooking-select').value,
    homeType: document.getElementById('home-select').value,
    budget: document.getElementById('budget-select').value,
    language: appState.language,
    notes: document.getElementById('notes-input').value.trim(),
  };
}

function setupTheme() {
  const prefersDark =
    window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const saved = localStorage.getItem('cb_theme');
  let dark = saved ? saved === 'dark' : prefersDark;

  function apply() {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    el.themeToggle.setAttribute('aria-pressed', String(dark));
    el.themeToggle.textContent = dark ? 'Light theme' : 'Dark theme';
  }

  el.themeToggle.addEventListener('click', () => {
    dark = !dark;
    localStorage.setItem('cb_theme', dark ? 'dark' : 'light');
    apply();
  });

  apply();
}

async function lazyInitEnhancements(actionsMeta) {
  if (!simulatorController) {
    const { initSimulator } = await import('./simulator.js');
    simulatorController = initSimulator({
      getState: () => ({ aqi: appState.aqi ?? 180, pm25: appState.pm25 }),
      actions: actionsMeta,
    });
  }

  if (!chatInitialized) {
    const { initChat } = await import('./chat.js');
    initChat({
      getLanguage: () => appState.language,
      getContext: () => {
        const p = getFormProfile();
        return {
          city: p.city,
          aqi: p.aqi,
          householdMembers: p.householdMembers.length > 0 ? p.householdMembers : ['adults'],
          commuteMode: p.commuteMode,
          cookingFuel: p.cookingFuel,
          budget: p.budget,
        };
      },
    });
    chatInitialized = true;
  }
}

async function init() {
  setupTheme();

  el.languageSelect.addEventListener('change', () => {
    appState.language = el.languageSelect.value;
    applyUiLanguage(appState.language);
  });

  el.cityInput.addEventListener('input', () => {
    clearTimeout(geocodeDebounceTimer);
    geocodeDebounceTimer = setTimeout(() => {
      runGeocodeSearch(el.cityInput.value);
    }, 320);
  });

  el.searchAqiBtn.addEventListener('click', async () => {
    const query = el.cityInput.value.trim();
    if (query.length < 2) {
      el.aqiError.textContent = 'Enter at least 2 characters for a city or area.';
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
    if (!Number.isFinite(manualAqi) || manualAqi < 0 || manualAqi > 999) {
      el.aqiError.textContent = 'Manual AQI must be between 0 and 999.';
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

  el.profileForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    el.formError.hidden = true;

    const profile = getFormProfile();
    if (profile.householdMembers.length === 0) {
      el.formError.textContent = 'Please select at least one household member group.';
      el.formError.hidden = false;
      return;
    }

    el.generateBtn.disabled = true;
    el.generateBtn.textContent = 'Generating plan…';
    el.planEmpty.hidden = true;
    el.planError.hidden = true;
    el.planContent.hidden = true;
    el.planLoading.hidden = false;

    try {
      const data = await generatePlanApi(profile);
      if (data.aqiStatus && appState.aqi === null) {
        renderAqiCard({
          city: profile.city,
          aqi: data.aqiStatus.aqi,
          pm25: profile.pm25,
          pm10: profile.pm10,
          category: data.aqiStatus.category,
          source: 'Manual / Default',
          cached: false,
        });
      }
      renderPlan(data.plan);
    } catch (error) {
      el.planLoading.hidden = true;
      el.planError.textContent = error.message || 'Could not generate plan right now.';
      el.planError.hidden = false;
    } finally {
      el.generateBtn.disabled = false;
      el.generateBtn.textContent = 'Generate My Clean Air Plan';
    }
  });

  el.printBtn.addEventListener('click', () => {
    window.print();
  });

  el.shareBtn.addEventListener('click', async () => {
    if (!appState.latestPlan) return;
    const { shareOrCopyPlan } = await import('./printPlan.js');
    await shareOrCopyPlan(appState.latestPlan, appState, showToast);
  });

  try {
    appState.meta = await fetchMeta();
  } catch {
    appState.meta = null;
  }

  await lazyInitEnhancements(appState.meta?.simulatorActions);
}

init();
