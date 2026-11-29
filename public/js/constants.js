export const REQUEST_TIMEOUT_MS = 50000;
export const GEOCODE_DEBOUNCE_MS = 320;
export const TOAST_DURATION_MS = 3200;
export const MIN_CITY_QUERY_LENGTH = 2;
export const MIN_CHAT_QUESTION_LENGTH = 2;
export const MAX_CHAT_TURNS = 6;
export const MESSAGES_PER_TURN = 2;

export const DEFAULT_CITY = 'New Delhi';
export const DEFAULT_LAT = 28.6139;
export const DEFAULT_LON = 77.209;
export const DEFAULT_FALLBACK_AQI = 180;
export const MIN_AQI = 0;
export const MAX_AQI = 999;

export const SIMULATOR_DEFAULTS = {
  HOURS_PER_DAY: 24,
  INDOOR_INFILTRATION_FACTOR: 0.65,
  MAX_REDUCTION: 0.9,
  EXPOSURE_SCORE_DIVISOR: 1.5,
  MAX_EXPOSURE_SCORE: 200,
};

export const PM25_BREAKPOINTS = [
  { aqiLow: 0, aqiHigh: 50, pmLow: 0, pmHigh: 12 },
  { aqiLow: 51, aqiHigh: 100, pmLow: 12.1, pmHigh: 35.4 },
  { aqiLow: 101, aqiHigh: 150, pmLow: 35.5, pmHigh: 55.4 },
  { aqiLow: 151, aqiHigh: 200, pmLow: 55.5, pmHigh: 150.4 },
  { aqiLow: 201, aqiHigh: 300, pmLow: 150.5, pmHigh: 250.4 },
  { aqiLow: 301, aqiHigh: 500, pmLow: 250.5, pmHigh: 500 },
];

export const AQI_CATEGORY_FALLBACK = [
  {
    key: 'good',
    label: 'Good',
    min: 0,
    max: 50,
    icon: 'leaf',
    colorToken: 'good',
    meaning: 'Air is clean with minimal health risk.',
  },
  {
    key: 'moderate',
    label: 'Moderate',
    min: 51,
    max: 100,
    icon: 'cloud',
    colorToken: 'moderate',
    meaning: 'Acceptable air quality; sensitive people may feel mild irritation.',
  },
  {
    key: 'sensitive',
    label: 'Unhealthy for Sensitive Groups',
    min: 101,
    max: 150,
    icon: 'alert',
    colorToken: 'sensitive',
    meaning: 'Kids, elderly, and asthma-prone people should cut heavy outdoor exertion.',
  },
  {
    key: 'unhealthy',
    label: 'Unhealthy',
    min: 151,
    max: 200,
    icon: 'shield',
    colorToken: 'unhealthy',
    meaning: 'Cut outdoor exercise and wear a mask outdoors.',
  },
  {
    key: 'very_unhealthy',
    label: 'Very Unhealthy',
    min: 201,
    max: 300,
    icon: 'octagon',
    colorToken: 'very-unhealthy',
    meaning: 'High health alert. Keep windows shut during peak smog.',
  },
  {
    key: 'hazardous',
    label: 'Hazardous',
    min: 301,
    max: Infinity,
    icon: 'skull',
    colorToken: 'hazardous',
    meaning: 'Severe smog emergency. Stay indoors and use a fitted N95 outdoors.',
  },
];

export const AQI_ICON_GLYPHS = {
  leaf: '🌿',
  'cloud-sun': '⛅',
  cloud: '⛅',
  'alert-triangle': '⚠️',
  alert: '⚠️',
  'shield-alert': '🛡️',
  shield: '🛡️',
  'octagon-alert': '🛑',
  octagon: '🛑',
  skull: '🚨',
};

export const DEFAULT_SIMULATOR_ACTIONS = [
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
