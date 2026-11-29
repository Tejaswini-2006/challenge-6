const {
  AQI_CATEGORIES,
  SAFE_MODE_AQI_THRESHOLD,
  VULNERABLE_MEMBERS,
} = require('../config/constants');

function categorizeAqi(aqiValue) {
  const numericAqi = Number(aqiValue);
  if (!Number.isFinite(numericAqi) || numericAqi < 0) {
    return AQI_CATEGORIES[0];
  }
  const rounded = Math.round(numericAqi);
  const found = AQI_CATEGORIES.find((cat) => rounded >= cat.min && rounded <= cat.max);
  return found || AQI_CATEGORIES[AQI_CATEGORIES.length - 1];
}

function evaluateAqiStatus(aqiValue, householdMembers = []) {
  const aqi = Math.max(0, Math.round(Number(aqiValue) || 0));
  const category = categorizeAqi(aqi);
  const vulnerablePresent = Array.isArray(householdMembers)
    ? householdMembers.some((member) => VULNERABLE_MEMBERS.includes(member))
    : false;
  const highAqi = aqi > SAFE_MODE_AQI_THRESHOLD;
  const safeMode = highAqi || vulnerablePresent;

  const safeModeReasons = [];
  if (highAqi) {
    safeModeReasons.push(`AQI (${aqi}) is above ${SAFE_MODE_AQI_THRESHOLD} (Hazardous zone)`);
  }
  if (vulnerablePresent) {
    safeModeReasons.push(
      'Household includes vulnerable members (kids, elderly, asthma-prone, or pregnant)'
    );
  }

  return {
    aqi,
    category,
    safeMode,
    vulnerablePresent,
    safeModeReasons,
  };
}

module.exports = {
  categorizeAqi,
  evaluateAqiStatus,
};
