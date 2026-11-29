import { fetchMeta } from './api.js';
import {
  DEFAULT_CITY,
  DEFAULT_FALLBACK_AQI,
  DEFAULT_LAT,
  DEFAULT_LON,
  TOAST_DURATION_MS,
} from './constants.js';
import { applyUiLanguage } from './i18n.js';
import { createLocationController } from './locationView.js';
import { createPlanController } from './planView.js';
import { initThemeToggle } from './theme.js';

const appState = {
  city: DEFAULT_CITY,
  lat: DEFAULT_LAT,
  lon: DEFAULT_LON,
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

function showToast(message) {
  const toastEl = document.getElementById('toast-region');
  toastEl.textContent = message;
  toastEl.hidden = false;
  setTimeout(() => {
    toastEl.hidden = true;
  }, TOAST_DURATION_MS);
}

async function lazyInitEnhancements(actionsMeta, getFormProfile) {
  if (!simulatorController) {
    const { initSimulator } = await import('./simulator.js');
    simulatorController = initSimulator({
      getState: () => ({ aqi: appState.aqi ?? DEFAULT_FALLBACK_AQI, pm25: appState.pm25 }),
      actions: actionsMeta,
    });
  }

  if (!chatInitialized) {
    const { initChat } = await import('./chat.js');
    initChat({
      getLanguage: () => appState.language,
      getContext: () => {
        const profile = getFormProfile();
        return {
          city: profile.city,
          aqi: profile.aqi,
          householdMembers:
            profile.householdMembers.length > 0 ? profile.householdMembers : ['adults'],
          commuteMode: profile.commuteMode,
          cookingFuel: profile.cookingFuel,
          budget: profile.budget,
        };
      },
    });
    chatInitialized = true;
  }
}

async function initApp() {
  initThemeToggle(document.getElementById('theme-toggle'));

  const languageSelect = document.getElementById('language-select');
  languageSelect.addEventListener('change', () => {
    appState.language = languageSelect.value;
    applyUiLanguage(appState.language);
  });

  const locationCtrl = createLocationController({
    appState,
    onAqiUpdated: () => {
      if (simulatorController) {
        simulatorController.recalculate();
      }
    },
  });

  const planCtrl = createPlanController({
    appState,
    locationCtrl,
    showToast,
  });

  try {
    appState.meta = await fetchMeta();
  } catch {
    appState.meta = null;
  }

  await lazyInitEnhancements(appState.meta?.simulatorActions, planCtrl.getFormProfile);
}

initApp();
