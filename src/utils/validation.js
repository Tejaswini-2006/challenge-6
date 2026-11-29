const {
  ALLOWED_BUDGETS,
  ALLOWED_COMMUTE_MODES,
  ALLOWED_COOKING_FUELS,
  ALLOWED_HOME_TYPES,
  ALLOWED_HOUSEHOLD_MEMBERS,
  ALLOWED_LANGUAGES,
  DEFAULT_FALLBACK_AQI,
  MAX_CHAT_HISTORY_CONTENT_LENGTH,
  MAX_CHAT_TURNS,
  MESSAGES_PER_TURN,
  VALIDATION_LIMITS,
} = require('../config/constants');
const { roundToOneDecimal } = require('./number');

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Escapes HTML special characters to prevent XSS in string contexts.
 * @param {string} value
 * @returns {string}
 */
function escapeHtml(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char]);
}

/**
 * Strips control characters, prompt-injection delimiter tokens, and collapses whitespace.
 * @param {*} value
 * @param {number} [maxLength=VALIDATION_LIMITS.DEFAULT_SANITIZE_LENGTH]
 * @returns {string}
 */
function sanitizeText(value, maxLength = VALIDATION_LIMITS.DEFAULT_SANITIZE_LENGTH) {
  if (typeof value !== 'string') return '';
  const cleaned = value
    // Remove ASCII control characters before trimming/clamping
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/<\/?USER_INPUT_JSON>/gi, '')
    .replace(/<\|.*?\|>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, maxLength);
}

/**
 * Validates and sanitises an optional particulate reading (PM2.5 or PM10).
 * @param {*} rawValue
 * @param {string} label
 * @param {string[]} errors
 * @returns {number|null}
 */
function parseOptionalParticulate(rawValue, label, errors) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return null;
  }
  const parsed = Number(rawValue);
  if (
    !Number.isFinite(parsed) ||
    parsed < VALIDATION_LIMITS.MIN_PM ||
    parsed > VALIDATION_LIMITS.MAX_PM
  ) {
    errors.push(`${label} must be a valid non-negative number.`);
    return null;
  }
  return roundToOneDecimal(parsed);
}

/**
 * Filters a list of raw household member keys against the server allow-list.
 * @param {*} rawMembers
 * @returns {string[]}
 */
function filterHouseholdMembers(rawMembers) {
  if (!Array.isArray(rawMembers)) return [];
  return [...new Set(rawMembers)].filter((member) => ALLOWED_HOUSEHOLD_MEMBERS.includes(member));
}

/**
 * Validates a geocoding city/area query string.
 * @param {*} rawQuery
 * @returns {{ valid: boolean, error?: string, query?: string }}
 */
function validateGeocodeQuery(rawQuery) {
  const query = sanitizeText(rawQuery, VALIDATION_LIMITS.MAX_CITY_LENGTH);
  if (query.length < VALIDATION_LIMITS.MIN_CITY_LENGTH) {
    return {
      valid: false,
      error: `Please enter at least ${VALIDATION_LIMITS.MIN_CITY_LENGTH} characters for a city or area.`,
    };
  }
  if (!/^[\p{L}\p{N}\s,.'-]+$/u.test(query)) {
    return {
      valid: false,
      error: 'Location contains unsupported characters.',
    };
  }
  return { valid: true, query };
}

/**
 * Validates geographic latitude and longitude coordinates.
 * @param {*} rawLat
 * @param {*} rawLon
 * @returns {{ valid: boolean, error?: string, lat?: number, lon?: number }}
 */
function validateCoordinates(rawLat, rawLon) {
  const lat = Number(rawLat);
  const lon = Number(rawLon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return { valid: false, error: 'Latitude and longitude must be valid numbers.' };
  }
  if (lat < VALIDATION_LIMITS.MIN_LAT || lat > VALIDATION_LIMITS.MAX_LAT) {
    return {
      valid: false,
      error: `Latitude is out of valid range (${VALIDATION_LIMITS.MIN_LAT} to ${VALIDATION_LIMITS.MAX_LAT}).`,
    };
  }
  if (lon < VALIDATION_LIMITS.MIN_LON || lon > VALIDATION_LIMITS.MAX_LON) {
    return {
      valid: false,
      error: `Longitude is out of valid range (${VALIDATION_LIMITS.MIN_LON} to ${VALIDATION_LIMITS.MAX_LON}).`,
    };
  }
  return { valid: true, lat, lon };
}

/**
 * Validates and sanitises a personalised clean-air plan request payload.
 * @param {*} body
 * @returns {{ valid: boolean, errors: string[], data?: object }}
 */
function validatePlanRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, errors: ['Request body must be a JSON object.'] };
  }

  const errors = [];
  const city = sanitizeText(body.city, VALIDATION_LIMITS.MAX_CITY_LENGTH);
  if (city.length < VALIDATION_LIMITS.MIN_CITY_LENGTH) {
    errors.push(
      `City or area name is required (at least ${VALIDATION_LIMITS.MIN_CITY_LENGTH} characters).`
    );
  }

  const aqi = Number(body.aqi);
  if (!Number.isFinite(aqi) || aqi < VALIDATION_LIMITS.MIN_AQI || aqi > VALIDATION_LIMITS.MAX_AQI) {
    errors.push(
      `AQI must be a number between ${VALIDATION_LIMITS.MIN_AQI} and ${VALIDATION_LIMITS.MAX_AQI}.`
    );
  }

  const pm25 = parseOptionalParticulate(body.pm25, 'PM2.5', errors);
  const pm10 = parseOptionalParticulate(body.pm10, 'PM10', errors);

  const householdMembers = filterHouseholdMembers(body.householdMembers);
  if (householdMembers.length === 0) {
    errors.push('Select at least one valid household member group.');
  }

  const commuteMode = ALLOWED_COMMUTE_MODES.includes(body.commuteMode) ? body.commuteMode : null;
  if (!commuteMode) errors.push('Select a valid commute mode.');

  const cookingFuel = ALLOWED_COOKING_FUELS.includes(body.cookingFuel) ? body.cookingFuel : null;
  if (!cookingFuel) errors.push('Select a valid cooking fuel.');

  const homeType = ALLOWED_HOME_TYPES.includes(body.homeType) ? body.homeType : null;
  if (!homeType) errors.push('Select a valid home type.');

  const budget = ALLOWED_BUDGETS.includes(body.budget) ? body.budget : null;
  if (!budget) errors.push('Select a valid budget tier (low, medium, or high).');

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    data: {
      city,
      aqi: Math.round(aqi),
      pm25,
      pm10,
      householdMembers,
      commuteMode,
      cookingFuel,
      homeType,
      budget,
      language: ALLOWED_LANGUAGES.includes(body.language) ? body.language : 'en',
      notes: sanitizeText(body.notes || '', VALIDATION_LIMITS.MAX_NOTES_LENGTH),
    },
  };
}

function sanitizeChatContext(rawContext) {
  const ctx = rawContext && typeof rawContext === 'object' ? rawContext : {};
  const city = sanitizeText(ctx.city || 'Unknown city', VALIDATION_LIMITS.MAX_CITY_LENGTH);
  const aqiValue = Number(ctx.aqi);
  const aqi =
    Number.isFinite(aqiValue) &&
    aqiValue >= VALIDATION_LIMITS.MIN_AQI &&
    aqiValue <= VALIDATION_LIMITS.MAX_AQI
      ? Math.round(aqiValue)
      : DEFAULT_FALLBACK_AQI;

  const householdMembers = filterHouseholdMembers(ctx.householdMembers);

  return {
    city,
    aqi,
    householdMembers: householdMembers.length > 0 ? householdMembers : ['adults'],
    commuteMode: ALLOWED_COMMUTE_MODES.includes(ctx.commuteMode) ? ctx.commuteMode : 'public_bus',
    cookingFuel: ALLOWED_COOKING_FUELS.includes(ctx.cookingFuel) ? ctx.cookingFuel : 'lpg',
    budget: ALLOWED_BUDGETS.includes(ctx.budget) ? ctx.budget : 'low',
  };
}

function sanitizeChatHistory(rawHistory) {
  if (!Array.isArray(rawHistory)) return [];
  const maxMessages = MAX_CHAT_TURNS * MESSAGES_PER_TURN;
  return rawHistory
    .slice(-maxMessages)
    .filter(
      (item) =>
        item &&
        typeof item === 'object' &&
        (item.role === 'user' || item.role === 'assistant') &&
        typeof item.content === 'string'
    )
    .map((item) => ({
      role: item.role,
      content: sanitizeText(item.content, MAX_CHAT_HISTORY_CONTENT_LENGTH),
    }))
    .filter((item) => item.content.length > 0);
}

/**
 * Validates and sanitises a follow-up chat request, enforcing the 6-turn sliding history limit.
 * @param {*} body
 * @returns {{ valid: boolean, errors: string[], data?: object }}
 */
function validateChatRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, errors: ['Request body must be a JSON object.'] };
  }

  const errors = [];
  const message = sanitizeText(body.message, VALIDATION_LIMITS.MAX_CHAT_MESSAGE_LENGTH);
  if (message.length < VALIDATION_LIMITS.MIN_CHAT_MESSAGE_LENGTH) {
    errors.push(
      `Please enter a question (at least ${VALIDATION_LIMITS.MIN_CHAT_MESSAGE_LENGTH} characters).`
    );
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    data: {
      message,
      language: ALLOWED_LANGUAGES.includes(body.language) ? body.language : 'en',
      context: sanitizeChatContext(body.context),
      history: sanitizeChatHistory(body.history),
    },
  };
}

module.exports = {
  escapeHtml,
  sanitizeText,
  validateGeocodeQuery,
  validateCoordinates,
  validatePlanRequest,
  validateChatRequest,
};
