const {
  DEFAULT_OUTDOOR_HOURS,
  EXPOSURE_SCORE_DIVISOR,
  HOURS_PER_DAY,
  INDOOR_INFILTRATION_FACTOR,
  MAX_EXPOSURE_SCORE,
  MAX_OUTDOOR_HOURS,
  MAX_SIMULATOR_REDUCTION,
  PM25_BREAKPOINTS,
  SIMULATOR_ACTIONS,
  VALIDATION_LIMITS,
} = require('../config/constants');
const { clampNumber, roundToOneDecimal } = require('../utils/number');

/**
 * Estimates ambient PM2.5 (µg/m³) from US AQI using piecewise linear inversion of EPA breakpoints.
 * @param {number} aqi
 * @returns {number}
 */
function estimatePm25FromAqi(aqi) {
  const clamped = Math.max(VALIDATION_LIMITS.MIN_AQI, Number(aqi) || 0);
  const band =
    PM25_BREAKPOINTS.find((b) => clamped <= b.aqiHigh) ||
    PM25_BREAKPOINTS[PM25_BREAKPOINTS.length - 1];
  const span = band.aqiHigh - band.aqiLow || 1;
  const ratio = (clamped - band.aqiLow) / span;
  return roundToOneDecimal(band.pmLow + ratio * (band.pmHigh - band.pmLow));
}

function computeCombinedReduction(activeActions) {
  const uniqueValidActions = [...new Set(activeActions)].filter((id) =>
    Boolean(SIMULATOR_ACTIONS[id])
  );

  let remainingFraction = 1;
  for (const actionId of uniqueValidActions) {
    remainingFraction *= 1 - SIMULATOR_ACTIONS[actionId].reductionFraction;
  }

  const clampedReduction = Math.min(MAX_SIMULATOR_REDUCTION, Math.max(0, 1 - remainingFraction));
  return { uniqueValidActions, clampedReduction };
}

/**
 * Calculates baseline and projected daily PM2.5 exposure scores for active What-If actions.
 * @param {object} params
 * @param {number} params.aqi - Current ambient AQI (0–999)
 * @param {number|null} [params.pm25=null] - Current ambient PM2.5 in µg/m³
 * @param {string[]} [params.activeActions=[]] - Active SIMULATOR_ACTIONS IDs
 * @param {number} [params.outdoorHours=DEFAULT_OUTDOOR_HOURS] - Daily outdoor hours (0–12)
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
function calculateExposureImpact({
  aqi,
  pm25 = null,
  activeActions = [],
  outdoorHours = DEFAULT_OUTDOOR_HOURS,
}) {
  const safeAqi = clampNumber(aqi, VALIDATION_LIMITS.MIN_AQI, VALIDATION_LIMITS.MAX_AQI, 0);
  const safeOutdoorHours = clampNumber(outdoorHours, 0, MAX_OUTDOOR_HOURS, DEFAULT_OUTDOOR_HOURS);
  const ambientPm25 =
    pm25 !== null && Number.isFinite(Number(pm25)) && Number(pm25) >= 0
      ? Number(pm25)
      : estimatePm25FromAqi(safeAqi);

  const outdoorWeight = safeOutdoorHours / HOURS_PER_DAY;
  const indoorWeight = 1 - outdoorWeight;
  const timeWeightedFactor = outdoorWeight + indoorWeight * INDOOR_INFILTRATION_FACTOR;

  const baselineEffectivePm25 = roundToOneDecimal(ambientPm25 * timeWeightedFactor);
  const baselineExposureScore = Math.min(
    MAX_EXPOSURE_SCORE,
    roundToOneDecimal(baselineEffectivePm25 / EXPOSURE_SCORE_DIVISOR)
  );

  const { uniqueValidActions, clampedReduction } = computeCombinedReduction(activeActions);
  const effectiveRemaining = 1 - clampedReduction;

  return {
    baselineExposureScore,
    projectedExposureScore: roundToOneDecimal(baselineExposureScore * effectiveRemaining),
    totalReductionPercent: Math.round(clampedReduction * 100),
    baselineEffectivePm25,
    projectedEffectivePm25: roundToOneDecimal(baselineEffectivePm25 * effectiveRemaining),
    appliedActions: uniqueValidActions,
    formulaSummary:
      'Effective PM2.5 = Ambient PM2.5 × Time-Weighted Infiltration × Π(1 − action_reduction), capped at 90% max reduction.',
  };
}

module.exports = {
  estimatePm25FromAqi,
  calculateExposureImpact,
};
