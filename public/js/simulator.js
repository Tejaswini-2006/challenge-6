const DEFAULT_ACTIONS = [
  {
    id: 'wear_n95_mask',
    reductionFraction: 0.3,
    label: 'Wear a fitted N95/FFP2 mask outdoors',
    note: 'Assumes proper nose-bridge seal during all outdoor trips.',
  },
  {
    id: 'switch_to_metro',
    reductionFraction: 0.2,
    label: 'Switch open road commute to Metro / WFH',
    note: 'Replaces high-traffic roadside PM2.5 exposure with enclosed transit or home.',
  },
  {
    id: 'smart_ventilation_sealing',
    reductionFraction: 0.15,
    label: 'Seal drafts at peak smog & ventilate 1–4 PM',
    note: 'Lowers indoor infiltration during morning/evening inversion peaks.',
  },
  {
    id: 'hepa_or_diy_purifier',
    reductionFraction: 0.28,
    label: 'Run bedroom HEPA or DIY box-fan filter',
    note: 'Assumes closed-door bedroom usage for 8+ sleep hours.',
  },
  {
    id: 'clean_cooking_shift',
    reductionFraction: 0.16,
    label: 'Use electric induction + exhaust during cooking',
    note: 'Avoids indoor combustion spikes during peak cooking hours.',
  },
  {
    id: 'stop_open_burning',
    reductionFraction: 0.12,
    label: 'Stop local waste/leaf burning & incense indoors',
    note: 'Eliminates acute local micro-plume PM2.5 spikes.',
  },
];

function estimatePm25Client(aqi) {
  const clamped = Math.max(0, Number(aqi) || 0);
  if (clamped <= 50) return Math.round((clamped / 50) * 12 * 10) / 10;
  if (clamped <= 100) return Math.round((12.1 + ((clamped - 51) / 49) * 23.3) * 10) / 10;
  if (clamped <= 150) return Math.round((35.5 + ((clamped - 101) / 49) * 19.9) * 10) / 10;
  if (clamped <= 200) return Math.round((55.5 + ((clamped - 151) / 49) * 94.9) * 10) / 10;
  if (clamped <= 300) return Math.round((150.5 + ((clamped - 201) / 99) * 99.9) * 10) / 10;
  return Math.round((250.5 + ((clamped - 301) / 199) * 249.5) * 10) / 10;
}

/**
 * Initializes the What-If simulator UI and binds live recalculation.
 * Uses the exact same documented multiplicative formula as the backend.
 */
export function initSimulator({ getState, actions }) {
  const actionList = Array.isArray(actions) && actions.length > 0 ? actions : DEFAULT_ACTIONS;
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
    const aqi = Number.isFinite(Number(state.aqi)) ? Number(state.aqi) : 180;
    const ambientPm25 =
      state.pm25 !== null && Number.isFinite(Number(state.pm25))
        ? Number(state.pm25)
        : estimatePm25Client(aqi);

    const outdoorHours = Number(slider.value) || 0;
    hoursLabel.textContent = String(outdoorHours);

    const outdoorWeight = outdoorHours / 24;
    const indoorWeight = 1 - outdoorWeight;
    const timeWeightedFactor = outdoorWeight * 1.0 + indoorWeight * 0.65;

    const baselineEffectivePm25 = Math.round(ambientPm25 * timeWeightedFactor * 10) / 10;
    const baselineScore = Math.min(200, Math.round((baselineEffectivePm25 / 1.5) * 10) / 10);

    let remainingFraction = 1;
    actionList.forEach((act) => {
      if (activeSet.has(act.id)) {
        remainingFraction *= 1 - act.reductionFraction;
      }
    });

    const clampedReduction = Math.min(0.9, Math.max(0, 1 - remainingFraction));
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
