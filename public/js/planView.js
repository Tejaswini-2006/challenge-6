import { generatePlanApi } from './api.js';
import { DEFAULT_FALLBACK_AQI } from './constants.js';

function getPlanElements() {
  return {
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
  };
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

/**
 * Initializes the household profile form, plan generation submission, and plan rendering.
 * @param {object} params
 * @param {object} params.appState
 * @param {object} params.locationCtrl
 * @param {Function} params.showToast
 * @returns {{ getFormProfile: Function }}
 */
export function createPlanController({ appState, locationCtrl, showToast }) {
  const el = getPlanElements();

  function getFormProfile() {
    const checkedMembers = Array.from(
      el.profileForm.querySelectorAll('input[name="householdMembers"]:checked')
    ).map((input) => input.value);

    return {
      city: locationCtrl.getCityInputValue() || appState.city,
      aqi:
        appState.aqi !== null
          ? appState.aqi
          : locationCtrl.getManualAqiValue() || DEFAULT_FALLBACK_AQI,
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
        locationCtrl.renderAqiCard({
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

  return { getFormProfile };
}
