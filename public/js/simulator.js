import {
  DEFAULT_FALLBACK_AQI,
  DEFAULT_SIMULATOR_ACTIONS,
  PM25_BREAKPOINTS,
  SIMULATOR_DEFAULTS,
} from './constants.js';

function estimatePm25Client(aqi) {
  const clamped = Math.max(0, Number(aqi) || 0);
  const band =
    PM25_BREAKPOINTS.find((b) => clamped <= b.aqiHigh) ||
    PM25_BREAKPOINTS[PM25_BREAKPOINTS.length - 1];
  const span = band.aqiHigh - band.aqiLow || 1;
  const ratio = (clamped - band.aqiLow) / span;
  return Math.round((band.pmLow + ratio * (band.pmHigh - band.pmLow)) * 10) / 10;
}

/**
 * Initializes the What-If daily exposure simulator and binds live recalculation.
 * @param {object} params
 * @param {Function} params.getState
 * @param {Array<object>} [params.actions]
 * @returns {{ recalculate: Function }}
 */
export function initSimulator({ getState, actions }) {
  const actionList =
    Array.isArray(actions) && actions.length > 0 ? actions : DEFAULT_SIMULATOR_ACTIONS;
  const togglesRoot = document.getElementById('simulator-toggles');
  const slider = document.getElementById('outdoor-hours-slider');
  const hoursLabel = document.getElementById('outdoor-hours-value');

  const baselineScoreEl = document.getElementById('sim-baseline-score');
  const projectedScoreEl = document.getElementById('sim-projected-score');
  const reductionPctEl = document.getElementById('sim-reduction-pct');
  const progressFillEl = document.getElementById('sim-progress-fill');
  const baselinePmEl = document.getElementById('sim-baseline-pm');
  const projectedPmEl = document.getElementById('sim-projected-pm');

  togglesRoot.replaceChildren();
  const activeSet = new Set();

  actionList.forEach((item) => {
    const labelEl = document.createElement('label');
    labelEl.className = 'sim-toggle-item';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = item.id;
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) activeSet.add(item.id);
      else activeSet.delete(item.id);
      recalculate();
    });

    const textWrap = document.createElement('span');
    const titleSpan = document.createElement('strong');
    titleSpan.textContent = `${item.label} (−${Math.round(item.reductionFraction * 100)}%)`;
    const noteSpan = document.createElement('span');
    noteSpan.className = 'sim-toggle-note';
    noteSpan.textContent = item.note;

    textWrap.append(titleSpan, noteSpan);
    labelEl.append(checkbox, textWrap);
    togglesRoot.appendChild(labelEl);
  });

  function recalculate() {
    const state = getState();
    const aqi = Number.isFinite(Number(state.aqi)) ? Number(state.aqi) : DEFAULT_FALLBACK_AQI;
    const ambientPm25 =
      state.pm25 !== null && Number.isFinite(Number(state.pm25))
        ? Number(state.pm25)
        : estimatePm25Client(aqi);

    const outdoorHours = Number(slider.value) || 0;
    hoursLabel.textContent = String(outdoorHours);

    const outdoorWeight = outdoorHours / SIMULATOR_DEFAULTS.HOURS_PER_DAY;
    const indoorWeight = 1 - outdoorWeight;
    const timeWeightedFactor =
      outdoorWeight + indoorWeight * SIMULATOR_DEFAULTS.INDOOR_INFILTRATION_FACTOR;

    const baselineEffectivePm25 = Math.round(ambientPm25 * timeWeightedFactor * 10) / 10;
    const baselineScore = Math.min(
      SIMULATOR_DEFAULTS.MAX_EXPOSURE_SCORE,
      Math.round((baselineEffectivePm25 / SIMULATOR_DEFAULTS.EXPOSURE_SCORE_DIVISOR) * 10) / 10
    );

    let remainingFraction = 1;
    actionList.forEach((act) => {
      if (activeSet.has(act.id)) {
        remainingFraction *= 1 - act.reductionFraction;
      }
    });

    const clampedReduction = Math.min(
      SIMULATOR_DEFAULTS.MAX_REDUCTION,
      Math.max(0, 1 - remainingFraction)
    );
    const effectiveRemaining = 1 - clampedReduction;
    const reductionPct = Math.round(clampedReduction * 100);
    const projectedPm25 = Math.round(baselineEffectivePm25 * effectiveRemaining * 10) / 10;
    const projectedScore = Math.round(baselineScore * effectiveRemaining * 10) / 10;

    baselineScoreEl.textContent = String(baselineScore);
    projectedScoreEl.textContent = String(projectedScore);
    reductionPctEl.textContent = `${reductionPct}%`;
    progressFillEl.style.width = `${reductionPct}%`;
    baselinePmEl.textContent = String(baselineEffectivePm25);
    projectedPmEl.textContent = String(projectedPm25);
  }

  slider.addEventListener('input', recalculate);
  recalculate();

  return { recalculate };
}
