const DEFAULT_PORT = 8080;
const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const FALLBACK_GEMINI_MODEL = 'gemini-3.1-flash-lite';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

const OPEN_METEO_GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const OPEN_METEO_AQI_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';

const API_TIMEOUT_MS = 18000;
const GEMINI_TIMEOUT_MS = 45000;
const MAX_RETRIES = 2;
const RETRY_BASE_DELAY_MS = 600;

const DEFAULT_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_CACHE_ENTRIES = 500;
const MAX_CHAT_TURNS = 6; // Keep last 6 conversation turns

const SAFE_MODE_AQI_THRESHOLD = 300;

const ALLOWED_LANGUAGES = ['en', 'hi', 'mr'];

const ALLOWED_HOUSEHOLD_MEMBERS = ['adults', 'kids', 'elderly', 'asthma_prone', 'pets', 'pregnant'];

const VULNERABLE_MEMBERS = ['kids', 'elderly', 'asthma_prone', 'pregnant'];

const ALLOWED_COMMUTE_MODES = [
  'walking',
  'cycling',
  'two_wheeler',
  'public_bus',
  'metro_rail',
  'car',
  'work_from_home',
];

const ALLOWED_COOKING_FUELS = [
  'lpg',
  'piped_gas',
  'electric_induction',
  'biomass_wood_coal',
  'mixed',
];

const ALLOWED_HOME_TYPES = ['flat_apartment', 'independent_house', 'semi_open_ventilated'];

const ALLOWED_BUDGETS = ['low', 'medium', 'high'];

const VALIDATION_LIMITS = {
  MAX_CITY_LENGTH: 100,
  MIN_CITY_LENGTH: 2,
  MAX_NOTES_LENGTH: 300,
  MAX_CHAT_MESSAGE_LENGTH: 500,
  MIN_AQI: 0,
  MAX_AQI: 999,
  MIN_PM: 0,
  MAX_PM: 2000,
  MIN_LAT: -90,
  MAX_LAT: 90,
  MIN_LON: -180,
  MAX_LON: 180,
};

/**
 * Standard 6-tier AQI scale matching "Good" through "Hazardous".
 */
const AQI_CATEGORIES = [
  {
    key: 'good',
    label: 'Good',
    min: 0,
    max: 50,
    icon: 'leaf',
    colorToken: 'good',
    meaning: 'Air is clean with minimal health risk for daily activities.',
  },
  {
    key: 'moderate',
    label: 'Moderate',
    min: 51,
    max: 100,
    icon: 'cloud-sun',
    colorToken: 'moderate',
    meaning: 'Acceptable air quality, though very sensitive people may feel mild irritation.',
  },
  {
    key: 'sensitive',
    label: 'Unhealthy for Sensitive Groups',
    min: 101,
    max: 150,
    icon: 'alert-triangle',
    colorToken: 'sensitive',
    meaning:
      'Kids, elderly, pregnant people, and asthma-prone members should limit heavy outdoor exertion.',
  },
  {
    key: 'unhealthy',
    label: 'Unhealthy',
    min: 151,
    max: 200,
    icon: 'shield-alert',
    colorToken: 'unhealthy',
    meaning:
      'Everyone may start feeling breathing discomfort; cut outdoor exercise and wear masks.',
  },
  {
    key: 'very_unhealthy',
    label: 'Very Unhealthy',
    min: 201,
    max: 300,
    icon: 'octagon-alert',
    colorToken: 'very-unhealthy',
    meaning: 'High health alert. Avoid outdoor workouts, keep windows shut during peak smog.',
  },
  {
    key: 'hazardous',
    label: 'Hazardous',
    min: 301,
    max: Infinity,
    icon: 'skull',
    colorToken: 'hazardous',
    meaning:
      'Severe smog emergency. Stay indoors as much as possible and use a well-fitted N95 mask outdoors.',
  },
];

/**
 * Transparent, documented parameters for the What-If daily exposure simulator.
 */
const SIMULATOR_ACTIONS = {
  wear_n95_mask: {
    id: 'wear_n95_mask',
    reductionFraction: 0.3,
    label: 'Wear a fitted N95/FFP2 mask outdoors',
    note: 'Assumes proper nose-bridge seal during all outdoor trips.',
  },
  switch_to_metro: {
    id: 'switch_to_metro',
    reductionFraction: 0.2,
    label: 'Switch open road commute to Metro / WFH',
    note: 'Replaces high-traffic roadside PM2.5 exposure with enclosed transit or home.',
  },
  smart_ventilation_sealing: {
    id: 'smart_ventilation_sealing',
    reductionFraction: 0.15,
    label: 'Seal drafts at peak smog & ventilate 1–4 PM',
    note: 'Lowers indoor infiltration during morning/evening inversion peaks.',
  },
  hepa_or_diy_purifier: {
    id: 'hepa_or_diy_purifier',
    reductionFraction: 0.28,
    label: 'Run bedroom HEPA or DIY box-fan filter',
    note: 'Assumes closed-door bedroom usage for 8+ sleep hours.',
  },
  clean_cooking_shift: {
    id: 'clean_cooking_shift',
    reductionFraction: 0.16,
    label: 'Use electric induction + exhaust during cooking',
    note: 'Avoids indoor combustion spikes during peak cooking hours.',
  },
  stop_open_burning: {
    id: 'stop_open_burning',
    reductionFraction: 0.12,
    label: 'Stop local waste/leaf burning & incense indoors',
    note: 'Eliminates acute local micro-plume PM2.5 spikes.',
  },
};

const MAX_SIMULATOR_REDUCTION = 0.9;
const INDOOR_INFILTRATION_FACTOR = 0.65;

module.exports = {
  DEFAULT_PORT,
  DEFAULT_GEMINI_MODEL,
  FALLBACK_GEMINI_MODEL,
  GEMINI_API_BASE,
  OPEN_METEO_GEOCODE_URL,
  OPEN_METEO_AQI_URL,
  API_TIMEOUT_MS,
  GEMINI_TIMEOUT_MS,
  MAX_RETRIES,
  RETRY_BASE_DELAY_MS,
  DEFAULT_CACHE_TTL_MS,
  MAX_CACHE_ENTRIES,
  MAX_CHAT_TURNS,
  SAFE_MODE_AQI_THRESHOLD,
  ALLOWED_LANGUAGES,
  ALLOWED_HOUSEHOLD_MEMBERS,
  VULNERABLE_MEMBERS,
  ALLOWED_COMMUTE_MODES,
  ALLOWED_COOKING_FUELS,
  ALLOWED_HOME_TYPES,
  ALLOWED_BUDGETS,
  VALIDATION_LIMITS,
  AQI_CATEGORIES,
  SIMULATOR_ACTIONS,
  MAX_SIMULATOR_REDUCTION,
  INDOOR_INFILTRATION_FACTOR,
};
