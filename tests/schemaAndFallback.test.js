const { validatePlanOutput } = require('../src/schemas/planSchema');
const { generateCleanAirPlan } = require('../src/services/geminiService');
const { fetchLiveAqi } = require('../src/services/openMeteoService');
const { TtlCache } = require('../src/utils/cache');
const app = require('../src/server');

function createValidPlanFixture() {
  const explainer = {
    why_it_works: 'N95 filter media traps fine PM2.5 droplets before inhalation.',
    estimated_pm2_5_exposure_reduction_percent: '25% - 35%',
    co2_or_emission_effect: 'Neutral (personal protection only)',
    confidence: 'high',
    assumption: 'Assumes tight nose-clip seal with minimal facial hair leakage.',
  };

  return {
    is_refusal: false,
    refusal_message: '',
    safe_mode_active: true,
    safe_mode_banner: 'Severe smog alert: limit outdoor time and use N95 masks.',
    medical_disclaimer: 'Informational guidance only; consult a doctor for breathing symptoms.',
    priority_top_3: [
      {
        title: 'Wear fitted N95 outdoors',
        action: 'Use a snug N95/FFP2 mask for every morning commute.',
        urgency: 'Immediate',
        impact_explainer: explainer,
      },
    ],
    morning_evening_routine: {
      best_outdoor_window: '1:00 PM – 3:30 PM',
      worst_outdoor_window: '6:00 AM – 9:30 AM and 7:30 PM – 11:30 PM',
      slots: [
        {
          time_window: 'Morning (6–9 AM)',
          title: 'Keep windows closed during inversion',
          action: 'Avoid morning jogs; exercise indoors.',
          impact_explainer: explainer,
        },
      ],
    },
    indoor_air_hacks: {
      ventilation_guidance: 'Open cross-windows briefly between 1–3 PM if haze lifts.',
      plants_reality_check:
        'Houseplants do not meaningfully remove PM2.5 in real homes; rely on sealing and filtration.',
      items: [
        {
          category: 'diy_low_cost',
          estimated_cost_inr: '₹1,200 – ₹1,800',
          title: 'Wet mop floors instead of dry sweeping',
          action: 'Damp mop daily so settled PM dust does not re-enter air.',
          impact_explainer: explainer,
        },
      ],
    },
    sustainable_alternatives: [
      {
        domain: 'transport',
        title: 'Shift two-wheeler trips to Metro',
        action: 'Use Metro for main office corridor twice or more per week.',
        impact_explainer: explainer,
      },
    ],
    community_actions: [
      {
        scale: 'apartment',
        title: 'Ban leaf & garbage burning in society',
        action: 'Ask RWA security to compost dry leaves instead of burning.',
        impact_explainer: explainer,
      },
    ],
  };
}

describe('JSON schema validation, API fallbacks, and serverless export', () => {
  test('server exports Express app instance without binding a port on import', () => {
    expect(typeof app).toBe('function');
    expect(typeof app.createApp).toBe('function');
  });

  test('generateCleanAirPlan throws 503 error instead of crashing when GEMINI_API_KEY is missing', async () => {
    const profile = {
      city: 'Delhi',
      aqi: 200,
      pm25: 120,
      pm10: 200,
      householdMembers: ['adults'],
      commuteMode: 'metro_rail',
      cookingFuel: 'lpg',
      homeType: 'flat_apartment',
      budget: 'low',
      language: 'en',
      notes: '',
    };
    const aqiStatus = {
      aqi: 200,
      category: { label: 'Unhealthy' },
      safeMode: false,
      vulnerablePresent: false,
    };

    await expect(generateCleanAirPlan(profile, aqiStatus, { apiKey: '' })).rejects.toMatchObject({
      statusCode: 503,
    });
  });

  test('validatePlanOutput accepts complete schema-compliant plan', () => {
    const plan = createValidPlanFixture();
    const res = validatePlanOutput(plan);
    expect(res.valid).toBe(true);
    expect(res.errors).toHaveLength(0);
  });

  test('validatePlanOutput rejects plan missing impact_explainer fields or containing extra properties', () => {
    const broken = createValidPlanFixture();
    delete broken.priority_top_3[0].impact_explainer.assumption;
    const res1 = validatePlanOutput(broken);
    expect(res1.valid).toBe(false);

    const extraProp = createValidPlanFixture();
    extraProp.unexpected_field = 'bad';
    const res2 = validatePlanOutput(extraProp);
    expect(res2.valid).toBe(false);
  });

  test('validatePlanOutput accepts valid polite refusal payload', () => {
    const refusal = {
      ...createValidPlanFixture(),
      is_refusal: true,
      refusal_message: 'I can only help with air quality and clean-air planning.',
      priority_top_3: [],
      morning_evening_routine: { best_outdoor_window: '', worst_outdoor_window: '', slots: [] },
      indoor_air_hacks: { ventilation_guidance: '', plants_reality_check: '', items: [] },
      sustainable_alternatives: [],
      community_actions: [],
    };
    const res = validatePlanOutput(refusal);
    expect(res.valid).toBe(true);
  });

  test('fetchLiveAqi falls back gracefully when Open-Meteo fails or returns invalid data', async () => {
    const cache = new TtlCache(60000);
    const failingFetch = async () => {
      throw new Error('Network unreachable');
    };

    const fallback = await fetchLiveAqi(28.61, 77.2, { fetchFn: failingFetch, cache });
    expect(fallback.fallbackRequired).toBe(true);
    expect(fallback.error).toMatch(/manual/i);

    const badPayloadFetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ current: {} }),
    });
    const fallback2 = await fetchLiveAqi(28.61, 77.2, { fetchFn: badPayloadFetch, cache });
    expect(fallback2.fallbackRequired).toBe(true);
  });

  test('fetchLiveAqi caches successful responses for subsequent calls', async () => {
    const cache = new TtlCache(60000);
    let callCount = 0;
    const okFetch = async () => {
      callCount += 1;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          current: { us_aqi: 240, pm2_5: 135.2, pm10: 210.5, time: '2026-11-29T12:00' },
        }),
      };
    };

    const first = await fetchLiveAqi(28.61, 77.2, { fetchFn: okFetch, cache });
    const second = await fetchLiveAqi(28.61, 77.2, { fetchFn: okFetch, cache });

    expect(first.fallbackRequired).toBe(false);
    expect(first.cached).toBe(false);
    expect(second.cached).toBe(true);
    expect(second.aqi).toBe(240);
    expect(callCount).toBe(1);
  });

  test('generateCleanAirPlan enforces schema validation and rejects malformed Gemini output', async () => {
    const validPlan = createValidPlanFixture();
    const okGeminiFetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: JSON.stringify(validPlan) }] } }],
      }),
    });

    const profile = {
      city: 'Delhi',
      aqi: 310,
      pm25: 180,
      pm10: 290,
      householdMembers: ['kids'],
      commuteMode: 'metro_rail',
      cookingFuel: 'lpg',
      homeType: 'flat_apartment',
      budget: 'medium',
      language: 'en',
      notes: '',
    };
    const aqiStatus = {
      aqi: 310,
      category: { label: 'Hazardous' },
      safeMode: true,
      vulnerablePresent: true,
    };

    const plan = await generateCleanAirPlan(profile, aqiStatus, {
      apiKey: 'test-key-123',
      fetchFn: okGeminiFetch,
    });
    expect(plan.safe_mode_active).toBe(true);
    expect(plan.priority_top_3).toHaveLength(1);

    const badGeminiFetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: '{"invalid": true}' }] } }],
      }),
    });

    await expect(
      generateCleanAirPlan(profile, aqiStatus, {
        apiKey: 'test-key-123',
        fetchFn: badGeminiFetch,
      })
    ).rejects.toThrow(/schema/i);
  });
});
