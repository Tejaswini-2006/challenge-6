/**
 * Rounds a finite numeric value to one decimal place.
 * @param {number} value
 * @returns {number}
 */
function roundToOneDecimal(value) {
  return Math.round(value * 10) / 10;
}

/**
 * Converts a raw value to a number rounded to one decimal place, or null if non-finite.
 * @param {*} rawValue
 * @returns {number|null}
 */
function roundOneDecimalOrNull(rawValue) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return null;
  }
  const parsed = Number(rawValue);
  return Number.isFinite(parsed) ? roundToOneDecimal(parsed) : null;
}

/**
 * Clamps a numeric input between min and max, falling back when non-finite.
 * @param {*} rawValue
 * @param {number} min
 * @param {number} max
 * @param {number} fallback
 * @returns {number}
 */
function clampNumber(rawValue, min, max, fallback) {
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, parsed));
}

module.exports = {
  roundToOneDecimal,
  roundOneDecimalOrNull,
  clampNumber,
};
