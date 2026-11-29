import {
  INDOOR_INFILTRATION_FACTOR,
  MAX_SIMULATOR_REDUCTION,
  SIMULATOR_ACTIONS,
} from '../config/constants.js';

/**
 * Estimates baseline PM2.5 (ug/m3) from US AQI if direct PM2.5 reading is unavailable.
 * Uses piecewise linear inversion of US EPA PM2.5 -> AQI breakpoints.
 * @param {number} aqi
 * @returns {number}
 */
export function estimatePm25FromAqi(aqi) {
  const clamped = Math.max(0, Number(aqi) || 0);
  if (clamped <= 50) return Math.round((clamped / 50) * 12 * 10) / 10;
  if (clamped <= 100) return Math.round((12.1 + ((clamped - 51) / 49) * 23.3) * 10) / 10;
  if (clamped <= 150) return Math.round((35.5 + ((clamped - 101) / 49) * 19.9) * 10) / 10;
  if (clamped <= 200) return Math.round((55.5 + ((clamped - 151) / 49) * 94.9) * 10) / 10;
  if (clamped <= 300) return Math.round((150.5 + ((clamped - 201) / 99) * 99.9) * 10) / 10;
  return Math.round((250.5 + ((clamped - 301) / 199) * 249.5) * 10) / 10;
}

/**
 * Transparent, documented What-If daily exposure score calculator.
 *
 * Formula:
 * 1. Baseline daily exposure index = round(min(100, (aqi / 400) * 100)) or scaled directly from AQI.
 *    We keep both an AQI-scaled Exposure Score (0–100+, where 100 = AQI 300 baseline hazard) and
 *    estimated effective PM2.5 (µg/m³) = ambientPM2.5 * INDOOR_INFILTRATION_FACTOR * remainingFraction.
 * 2. Active interventions combine multiplicatively:
 *    remainingFraction = Π (1 - action.reductionFraction)
 * 3. Total reduction percent is capped at MAX_SIMULATOR_REDUCTION (90%) to avoid unrealistic claims.
 *
 * @param {object} params
 * @param {number} params.aqi - Current ambient AQI
 * @param {number|null} [params.pm25=null] - Current ambient PM2.5 in µg/m³
 * @param {string[]} [params.activeActions=[]] - Array of active SIMULATOR_ACTIONS IDs
 * @param {number} [params.outdoorHours=2] - Hours spent outdoors per day (0–12)
 * @returns {{
 *   baselineExposureScore: number,
 *   projectedExposureScore: number,
 *   totalReductionPercent: number,
 *   baselineEffectivePm25: number,
 *   projectedEffectivePm25: number,
 *   appliedActions: string[],
 *   formulaSummary: string
 * }}
 */
export function calculateExposureImpact({
  aqi,
  pm25 = null,
  activeActions = [],
  outdoorHours = 2,
}) {
  const safeAqi = Math.max(0, Math.min(999, Number(aqi) || 0));
  const safeOutdoorHours = Math.max(0, Math.min(12, Number(outdoorHours) || 0));
  const ambientPm25 =
    pm25 !== null && Number.isFinite(Number(pm25)) && Number(pm25) >= 0
      ? Number(pm25)
      : estimatePm25FromAqi(safeAqi);

  // Time-weighted infiltration: outdoors = 1.0 * ambient, indoors = INDOOR_INFILTRATION_FACTOR * ambient
  const outdoorWeight = safeOutdoorHours / 24;
  const indoorWeight = 1 - outdoorWeight;
  const timeWeightedFactor = outdoorWeight * 1.0 + indoorWeight * INDOOR_INFILTRATION_FACTOR;

  const baselineEffectivePm25 = Math.round(ambientPm25 * timeWeightedFactor * 10) / 10;
  // Exposure score normalized so 150 µg/m³ effective PM2.5 ~ 100 points (clamped 0–200)
  const baselineExposureScore = Math.min(200, Math.round((baselineEffectivePm25 / 1.5) * 10) / 10);

  const uniqueValidActions = [...new Set(activeActions)].filter((id) =>
    Boolean(SIMULATOR_ACTIONS[id])
  );

  let remainingFraction = 1;
  for (const actionId of uniqueValidActions) {
    remainingFraction *= 1 - SIMULATOR_ACTIONS[actionId].reductionFraction;
  }

  const rawReduction = 1 - remainingFraction;
  const clampedReduction = Math.min(MAX_SIMULATOR_REDUCTION, Math.max(0, rawReduction));
  const effectiveRemaining = 1 - clampedReduction;

  const totalReductionPercent = Math.round(clampedReduction * 100);
  const projectedEffectivePm25 = Math.round(baselineEffectivePm25 * effectiveRemaining * 10) / 10;
  const projectedExposureScore = Math.round(baselineExposureScore * effectiveRemaining * 10) / 10;

  return {
    baselineExposureScore,
    projectedExposureScore,
    totalReductionPercent,
    baselineEffectivePm25,
    projectedEffectivePm25,
    appliedActions: uniqueValidActions,
    formulaSummary:
      'Effective PM2.5 = Ambient PM2.5 × Time-Weighted Infiltration × Π(1 − action_reduction), capped at 90% max reduction.',
  };
}
