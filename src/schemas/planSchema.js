const Ajv = require('ajv');

const ajv = new Ajv({ allErrors: true, strict: false });

const IMPACT_EXPLAINER_REQUIRED = [
  'why_it_works',
  'estimated_pm2_5_exposure_reduction_percent',
  'co2_or_emission_effect',
  'confidence',
  'assumption',
];

function buildImpactExplainerSchema(strict) {
  const minLen = strict ? { minLength: 1 } : {};
  return {
    type: 'object',
    ...(strict ? { additionalProperties: false } : {}),
    properties: {
      why_it_works: {
        type: 'string',
        ...minLen,
        description: 'Plain-language mechanism of why this works.',
      },
      estimated_pm2_5_exposure_reduction_percent: {
        type: 'string',
        ...minLen,
        description: 'Realistic range string like "15% - 30%", never a single fake-precise figure.',
      },
      co2_or_emission_effect: {
        type: 'string',
        ...minLen,
        description: 'Honest CO2 or local emission effect, or Neutral if personal protection only.',
      },
      confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
      assumption: {
        type: 'string',
        ...minLen,
        description: 'One concise sentence stating the main assumption behind this estimate.',
      },
    },
    required: IMPACT_EXPLAINER_REQUIRED,
  };
}

function buildRecommendationSchema(strict, extraProperties = {}, extraRequired = []) {
  const minLen = strict ? { minLength: 1 } : {};
  return {
    type: 'object',
    ...(strict ? { additionalProperties: false } : {}),
    properties: {
      title: { type: 'string', ...minLen },
      action: { type: 'string', ...minLen },
      ...extraProperties,
      impact_explainer: buildImpactExplainerSchema(strict),
    },
    required: ['title', 'action', ...extraRequired, 'impact_explainer'],
  };
}

function buildPlanSchema(strict) {
  const minLen = strict ? { minLength: 1 } : {};
  const extraProps = strict ? { additionalProperties: false } : {};

  return {
    type: 'object',
    ...extraProps,
    properties: {
      is_refusal: { type: 'boolean' },
      refusal_message: { type: 'string' },
      safe_mode_active: { type: 'boolean' },
      safe_mode_banner: { type: 'string' },
      medical_disclaimer: { type: 'string', ...minLen },
      priority_top_3: {
        type: 'array',
        ...(strict ? { maxItems: 3 } : {}),
        items: buildRecommendationSchema(strict, { urgency: { type: 'string', ...minLen } }, [
          'urgency',
        ]),
      },
      morning_evening_routine: {
        type: 'object',
        ...extraProps,
        properties: {
          best_outdoor_window: { type: 'string' },
          worst_outdoor_window: { type: 'string' },
          slots: {
            type: 'array',
            items: buildRecommendationSchema(
              strict,
              { time_window: { type: 'string', ...minLen } },
              ['time_window']
            ),
          },
        },
        required: ['best_outdoor_window', 'worst_outdoor_window', 'slots'],
      },
      indoor_air_hacks: {
        type: 'object',
        ...extraProps,
        properties: {
          ventilation_guidance: { type: 'string' },
          plants_reality_check: { type: 'string' },
          items: {
            type: 'array',
            items: buildRecommendationSchema(
              strict,
              {
                category: {
                  type: 'string',
                  enum: ['ventilation', 'diy_low_cost', 'purifier', 'plants_honest_view'],
                },
                estimated_cost_inr: { type: 'string', ...minLen },
              },
              ['category', 'estimated_cost_inr']
            ),
          },
        },
        required: ['ventilation_guidance', 'plants_reality_check', 'items'],
      },
      sustainable_alternatives: {
        type: 'array',
        items: buildRecommendationSchema(
          strict,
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
        items: buildRecommendationSchema(
          strict,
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
}

const GEMINI_RESPONSE_SCHEMA = buildPlanSchema(false);
const PLAN_AJV_SCHEMA = buildPlanSchema(true);
const validateCompiled = ajv.compile(PLAN_AJV_SCHEMA);

/**
 * Validates parsed Gemini JSON output against the strict server Ajv schema
 * and verifies non-empty recommendation sections when `is_refusal` is false.
 * @param {*} payload
 * @returns {{ valid: boolean, errors: string[] }}
 */
function validatePlanOutput(payload) {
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

module.exports = {
  GEMINI_RESPONSE_SCHEMA,
  PLAN_AJV_SCHEMA,
  validatePlanOutput,
};
