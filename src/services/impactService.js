const {
  INDOOR_INFILTRATION_FACTOR,
  MAX_SIMULATOR_REDUCTION,
  SIMULATOR_ACTIONS,
} = require('../config/constants');

function estimatePm25FromAqi(aqi) {
  const clamped = Math.max(0, Number(aqi) || 0);
  if (clamped <= 50) return Math.round((clamped / 50) * 12 * 10) / 10;
  if (clamped <= 100) return Math.round((12.1 + ((clamped - 51) / 49) * 23.3) * 10) / 10;
  if (clamped <= 150) return Math.round((35.5 + ((clamped - 101) / 49) * 19.9) * 10) / 10;
  if (clamped <= 200) return Math.round((55.5 + ((clamped - 151) / 49) * 94.9) * 10) / 10;
  if (clamped <= 300) return Math.round((150.5 + ((clamped - 201) / 99) * 99.9) * 10) / 10;
  return Math.round((250.5 + ((clamped - 301) / 199) * 249.5) * 10) / 10;
}

function calculateExposureImpact({ aqi, pm25 = null, activeActions = [], outdoorHours = 2 }) {
  const safeAqi = Math.max(0, Math.min(999, Number(aqi) || 0));
  const safeOutdoorHours = Math.max(0, Math.min(12, Number(outdoorHours) || 0));
  const ambientPm25 =
    pm25 !== null && Number.isFinite(Number(pm25)) && Number(pm25) >= 0
      ? Number(pm25)
      : estimatePm25FromAqi(safeAqi);

  const outdoorWeight = safeOutdoorHours / 24;
  const indoorWeight = 1 - outdoorWeight;
  const timeWeightedFactor = outdoorWeight * 1.0 + indoorWeight * INDOOR_INFILTRATION_FACTOR;

  const baselineEffectivePm25 = Math.round(ambientPm25 * timeWeightedFactor * 10) / 10;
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

module.exports = {
  estimatePm25FromAqi,
  calculateExposureImpact,
};
