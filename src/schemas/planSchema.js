import Ajv from 'ajv';

const ajv = new Ajv({ allErrors: true, strict: false });

const IMPACT_EXPLAINER_PROPERTIES = {
  why_it_works: { type: 'string', description: 'Plain-language mechanism of why this works.' },
  estimated_pm2_5_exposure_reduction_percent: {
    type: 'string',
    description: 'Realistic range string like "15% - 30%", never a single fake-precise figure.',
  },
  co2_or_emission_effect: {
    type: 'string',
    description: 'Honest CO2 or local emission effect, or Neutral if personal protection only.',
  },
  confidence: {
    type: 'string',
    enum: ['high', 'medium', 'low'],
  },
  assumption: {
    type: 'string',
    description: 'One concise sentence stating the main assumption behind this estimate.',
  },
};

const IMPACT_EXPLAINER_REQUIRED = [
  'why_it_works',
  'estimated_pm2_5_exposure_reduction_percent',
  'co2_or_emission_effect',
  'confidence',
  'assumption',
];

function makeRecommendationSchema(extraProperties = {}, extraRequired = []) {
  return {
    type: 'object',
    properties: {
      title: { type: 'string' },
      action: { type: 'string' },
      ...extraProperties,
      impact_explainer: {
        type: 'object',
        properties: IMPACT_EXPLAINER_PROPERTIES,
        required: IMPACT_EXPLAINER_REQUIRED,
      },
    },
    required: ['title', 'action', ...extraRequired, 'impact_explainer'],
  };
}

/**
 * Gemini API compatible responseSchema (OpenAPI 3.0 subset, no additionalProperties).
 */
export const GEMINI_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    is_refusal: { type: 'boolean' },
    refusal_message: { type: 'string' },
    safe_mode_active: { type: 'boolean' },
    safe_mode_banner: { type: 'string' },
    medical_disclaimer: { type: 'string' },
    priority_top_3: {
      type: 'array',
      items: makeRecommendationSchema({ urgency: { type: 'string' } }, ['urgency']),
    },
    morning_evening_routine: {
      type: 'object',
      properties: {
        best_outdoor_window: { type: 'string' },
        worst_outdoor_window: { type: 'string' },
        slots: {
          type: 'array',
          items: makeRecommendationSchema({ time_window: { type: 'string' } }, ['time_window']),
        },
      },
      required: ['best_outdoor_window', 'worst_outdoor_window', 'slots'],
    },
    indoor_air_hacks: {
      type: 'object',
      properties: {
        ventilation_guidance: { type: 'string' },
        plants_reality_check: { type: 'string' },
        items: {
          type: 'array',
          items: makeRecommendationSchema(
            {
              category: {
                type: 'string',
                enum: ['ventilation', 'diy_low_cost', 'purifier', 'plants_honest_view'],
              },
              estimated_cost_inr: { type: 'string' },
            },
            ['category', 'estimated_cost_inr']
          ),
        },
      },
      required: ['ventilation_guidance', 'plants_reality_check', 'items'],
    },
    sustainable_alternatives: {
      type: 'array',
      items: makeRecommendationSchema(
        {
          domain: {
            type: 'string',
            enum: ['transport', 'cooking', 'heating', 'waste_burning'],
          },
        },
        ['domain']
      ),
    },
    community_actions: {
      type: 'array',
      items: makeRecommendationSchema(
        {
          scale: { type: 'string', enum: ['apartment', 'neighbourhood', 'ward'] },
        },
        ['scale']
      ),
    },
  },
  required: [
    'is_refusal',
    'refusal_message',
    'safe_mode_active',
    'safe_mode_banner',
    'medical_disclaimer',
    'priority_top_3',
    'morning_evening_routine',
    'indoor_air_hacks',
    'sustainable_alternatives',
    'community_actions',
  ],
};

function makeStrictRecommendationSchema(extraProperties = {}, extraRequired = []) {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      title: { type: 'string', minLength: 1 },
      action: { type: 'string', minLength: 1 },
      ...extraProperties,
      impact_explainer: {
        type: 'object',
        additionalProperties: false,
        properties: {
          why_it_works: { type: 'string', minLength: 1 },
          estimated_pm2_5_exposure_reduction_percent: { type: 'string', minLength: 1 },
          co2_or_emission_effect: { type: 'string', minLength: 1 },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
          assumption: { type: 'string', minLength: 1 },
        },
        required: IMPACT_EXPLAINER_REQUIRED,
      },
    },
    required: ['title', 'action', ...extraRequired, 'impact_explainer'],
  };
}

/**
 * Strict JSON Schema Draft-07 used by Ajv on the server before returning any AI output.
 */
export const PLAN_AJV_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    is_refusal: { type: 'boolean' },
    refusal_message: { type: 'string' },
    safe_mode_active: { type: 'boolean' },
    safe_mode_banner: { type: 'string' },
    medical_disclaimer: { type: 'string', minLength: 1 },
    priority_top_3: {
      type: 'array',
      maxItems: 3,
      items: makeStrictRecommendationSchema({ urgency: { type: 'string', minLength: 1 } }, [
        'urgency',
      ]),
    },
    morning_evening_routine: {
      type: 'object',
      additionalProperties: false,
      properties: {
        best_outdoor_window: { type: 'string' },
        worst_outdoor_window: { type: 'string' },
        slots: {
          type: 'array',
          items: makeStrictRecommendationSchema({ time_window: { type: 'string', minLength: 1 } }, [
            'time_window',
          ]),
        },
      },
      required: ['best_outdoor_window', 'worst_outdoor_window', 'slots'],
    },
    indoor_air_hacks: {
      type: 'object',
      additionalProperties: false,
      properties: {
        ventilation_guidance: { type: 'string' },
        plants_reality_check: { type: 'string' },
        items: {
          type: 'array',
          items: makeStrictRecommendationSchema(
            {
              category: {
                type: 'string',
                enum: ['ventilation', 'diy_low_cost', 'purifier', 'plants_honest_view'],
              },
              estimated_cost_inr: { type: 'string', minLength: 1 },
            },
            ['category', 'estimated_cost_inr']
          ),
        },
      },
      required: ['ventilation_guidance', 'plants_reality_check', 'items'],
    },
    sustainable_alternatives: {
      type: 'array',
      items: makeStrictRecommendationSchema(
        {
          domain: {
            type: 'string',
            enum: ['transport', 'cooking', 'heating', 'waste_burning'],
          },
        },
        ['domain']
      ),
    },
    community_actions: {
      type: 'array',
      items: makeStrictRecommendationSchema(
        {
          scale: { type: 'string', enum: ['apartment', 'neighbourhood', 'ward'] },
        },
        ['scale']
      ),
    },
  },
  required: [
    'is_refusal',
    'refusal_message',
    'safe_mode_active',
    'safe_mode_banner',
    'medical_disclaimer',
    'priority_top_3',
    'morning_evening_routine',
    'indoor_air_hacks',
    'sustainable_alternatives',
    'community_actions',
  ],
};

const validateCompiled = ajv.compile(PLAN_AJV_SCHEMA);

/**
 * Validates parsed Gemini JSON output against the strict server schema.
 * Also enforces non-empty recommendation lists when `is_refusal` is false.
 * @param {*} payload
 * @returns {{ valid: boolean, errors: string[] }}
 */
export function validatePlanOutput(payload) {
  const valid = validateCompiled(payload);
  if (!valid) {
    const errors = (validateCompiled.errors || []).map(
      (err) => `${err.instancePath || 'root'} ${err.message}`
    );
    return { valid: false, errors };
  }

  if (payload.is_refusal) {
    if (!payload.refusal_message || payload.refusal_message.trim().length === 0) {
      return { valid: false, errors: ['Refusal response must include a refusal_message.'] };
    }
    return { valid: true, errors: [] };
  }

  const contentErrors = [];
  if (payload.priority_top_3.length === 0) {
    contentErrors.push('priority_top_3 must contain at least 1 item when not a refusal.');
  }
  if (payload.morning_evening_routine.slots.length === 0) {
    contentErrors.push('morning_evening_routine.slots must contain at least 1 item.');
  }
  if (payload.indoor_air_hacks.items.length === 0) {
    contentErrors.push('indoor_air_hacks.items must contain at least 1 item.');
  }
  if (payload.sustainable_alternatives.length === 0) {
    contentErrors.push('sustainable_alternatives must contain at least 1 item.');
  }
  if (payload.community_actions.length === 0) {
    contentErrors.push('community_actions must contain at least 1 item.');
  }

  return {
    valid: contentErrors.length === 0,
    errors: contentErrors,
  };
}
