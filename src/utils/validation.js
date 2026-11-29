import {
  ALLOWED_BUDGETS,
  ALLOWED_COMMUTE_MODES,
  ALLOWED_COOKING_FUELS,
  ALLOWED_HOME_TYPES,
  ALLOWED_HOUSEHOLD_MEMBERS,
  ALLOWED_LANGUAGES,
  MAX_CHAT_TURNS,
  VALIDATION_LIMITS,
} from '../config/constants.js';

const HTML_ESCAPE_MAP = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Escapes HTML special characters to prevent XSS in any string context.
 * @param {string} value
 * @returns {string}
 */
export function escapeHtml(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char]);
}

/**
 * Strips control chars, fake delimiter tags, and excessive whitespace from user input.
 * @param {*} value
 * @param {number} maxLength
 * @returns {string}
 */
export function sanitizeText(value, maxLength = 200) {
  if (typeof value !== 'string') return '';
  const cleaned = value
    // Remove ASCII control characters except standard space
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    // Neutralize prompt-injection delimiter patterns
    .replace(/<\/?USER_INPUT_JSON>/gi, '')
    .replace(/<\|.*?\|>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, maxLength);
}

/**
 * Validates a geocoding city/area query string.
 * @param {*} rawQuery
 * @returns {{ valid: boolean, error?: string, query?: string }}
 */
export function validateGeocodeQuery(rawQuery) {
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
export function validateCoordinates(rawLat, rawLon) {
  const lat = Number(rawLat);
  const lon = Number(rawLon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return { valid: false, error: 'Latitude and longitude must be valid numbers.' };
  }
  if (lat < VALIDATION_LIMITS.MIN_LAT || lat > VALIDATION_LIMITS.MAX_LAT) {
    return { valid: false, error: 'Latitude is out of valid range (-90 to 90).' };
  }
  if (lon < VALIDATION_LIMITS.MIN_LON || lon > VALIDATION_LIMITS.MAX_LON) {
    return { valid: false, error: 'Longitude is out of valid range (-180 to 180).' };
  }
  return { valid: true, lat, lon };
}

/**
 * Validates and sanitises a personalised clean-air plan request payload.
 * @param {*} body
 * @returns {{ valid: boolean, errors: string[], data?: object }}
 */
export function validatePlanRequest(body) {
  const errors = [];
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, errors: ['Request body must be a JSON object.'] };
  }

  const city = sanitizeText(body.city, VALIDATION_LIMITS.MAX_CITY_LENGTH);
  if (city.length < VALIDATION_LIMITS.MIN_CITY_LENGTH) {
    errors.push('City or area name is required (at least 2 characters).');
  }

  const aqi = Number(body.aqi);
  if (!Number.isFinite(aqi) || aqi < VALIDATION_LIMITS.MIN_AQI || aqi > VALIDATION_LIMITS.MAX_AQI) {
    errors.push(
      `AQI must be a number between ${VALIDATION_LIMITS.MIN_AQI} and ${VALIDATION_LIMITS.MAX_AQI}.`
    );
  }

  let pm25 = null;
  if (body.pm25 !== undefined && body.pm25 !== null && body.pm25 !== '') {
    const parsedPm25 = Number(body.pm25);
    if (
      !Number.isFinite(parsedPm25) ||
      parsedPm25 < VALIDATION_LIMITS.MIN_PM ||
      parsedPm25 > VALIDATION_LIMITS.MAX_PM
    ) {
      errors.push('PM2.5 must be a valid non-negative number.');
    } else {
      pm25 = Math.round(parsedPm25 * 10) / 10;
    }
  }

  let pm10 = null;
  if (body.pm10 !== undefined && body.pm10 !== null && body.pm10 !== '') {
    const parsedPm10 = Number(body.pm10);
    if (
      !Number.isFinite(parsedPm10) ||
      parsedPm10 < VALIDATION_LIMITS.MIN_PM ||
      parsedPm10 > VALIDATION_LIMITS.MAX_PM
    ) {
      errors.push('PM10 must be a valid non-negative number.');
    } else {
      pm10 = Math.round(parsedPm10 * 10) / 10;
    }
  }

  const rawMembers = Array.isArray(body.householdMembers) ? body.householdMembers : [];
  const householdMembers = [...new Set(rawMembers)].filter((m) =>
    ALLOWED_HOUSEHOLD_MEMBERS.includes(m)
  );
  if (householdMembers.length === 0) {
    errors.push('Select at least one valid household member group.');
  }

  const commuteMode = ALLOWED_COMMUTE_MODES.includes(body.commuteMode) ? body.commuteMode : null;
  if (!commuteMode) {
    errors.push('Select a valid commute mode.');
  }

  const cookingFuel = ALLOWED_COOKING_FUELS.includes(body.cookingFuel) ? body.cookingFuel : null;
  if (!cookingFuel) {
    errors.push('Select a valid cooking fuel.');
  }

  const homeType = ALLOWED_HOME_TYPES.includes(body.homeType) ? body.homeType : null;
  if (!homeType) {
    errors.push('Select a valid home type.');
  }

  const budget = ALLOWED_BUDGETS.includes(body.budget) ? body.budget : null;
  if (!budget) {
    errors.push('Select a valid budget tier (low, medium, or high).');
  }

  const language = ALLOWED_LANGUAGES.includes(body.language) ? body.language : 'en';
  const notes = sanitizeText(body.notes || '', VALIDATION_LIMITS.MAX_NOTES_LENGTH);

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
      language,
      notes,
    },
  };
}

/**
 * Validates and sanitises a follow-up chat request, enforcing max 6 turns of history.
 * @param {*} body
 * @returns {{ valid: boolean, errors: string[], data?: object }}
 */
export function validateChatRequest(body) {
  const errors = [];
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, errors: ['Request body must be a JSON object.'] };
  }

  const message = sanitizeText(body.message, VALIDATION_LIMITS.MAX_CHAT_MESSAGE_LENGTH);
  if (message.length < 2) {
    errors.push('Please enter a question (at least 2 characters).');
  }

  const language = ALLOWED_LANGUAGES.includes(body.language) ? body.language : 'en';

  const rawContext = body.context && typeof body.context === 'object' ? body.context : {};
  const city = sanitizeText(rawContext.city || 'Unknown city', VALIDATION_LIMITS.MAX_CITY_LENGTH);
  const aqiValue = Number(rawContext.aqi);
  const aqi =
    Number.isFinite(aqiValue) &&
    aqiValue >= VALIDATION_LIMITS.MIN_AQI &&
    aqiValue <= VALIDATION_LIMITS.MAX_AQI
      ? Math.round(aqiValue)
      : 150;

  const householdMembers = Array.isArray(rawContext.householdMembers)
    ? [...new Set(rawContext.householdMembers)].filter((m) => ALLOWED_HOUSEHOLD_MEMBERS.includes(m))
    : ['adults'];

  const rawHistory = Array.isArray(body.history) ? body.history : [];
  // Keep at most the last 6 turns (up to 12 messages: 6 user + 6 assistant)
  const maxMessages = MAX_CHAT_TURNS * 2;
  const sanitizedHistory = rawHistory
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
      content: sanitizeText(item.content, 1000),
    }))
    .filter((item) => item.content.length > 0);

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    data: {
      message,
      language,
      context: {
        city,
        aqi,
        householdMembers: householdMembers.length > 0 ? householdMembers : ['adults'],
        commuteMode: ALLOWED_COMMUTE_MODES.includes(rawContext.commuteMode)
          ? rawContext.commuteMode
          : 'public_bus',
        cookingFuel: ALLOWED_COOKING_FUELS.includes(rawContext.cookingFuel)
          ? rawContext.cookingFuel
          : 'lpg',
        budget: ALLOWED_BUDGETS.includes(rawContext.budget) ? rawContext.budget : 'low',
      },
      history: sanitizedHistory,
    },
  };
}
