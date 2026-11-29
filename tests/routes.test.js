const { EventEmitter } = require('node:events');
const { Readable } = require('node:stream');
const appModule = require('../src/server');
const { AppError } = require('../src/utils/errors');

/**
 * Invokes the Express app in memory (no TCP socket required) to test full middleware & routing.
 */
function invokeApp(app, { method = 'GET', url = '/', body = null, headers = {} }) {
  return new Promise((resolve, reject) => {
    const payload = body !== null ? Buffer.from(JSON.stringify(body)) : null;
    const req = payload ? Readable.from([payload]) : Readable.from([]);

    req.method = method;
    req.url = url;
    req.originalUrl = url;
    req.headers = {
      host: 'localhost:8080',
      ...(payload
        ? {
            'content-type': 'application/json',
            'content-length': String(payload.length),
          }
        : {}),
      ...headers,
    };
    req.socket = { remoteAddress: '127.0.0.1' };
    req.connection = req.socket;

    const resHeaders = {};
    const res = new EventEmitter();
    res.statusCode = 200;
    res.headersSent = false;
    res.locals = {};
    res.setHeader = (name, val) => {
      resHeaders[name.toLowerCase()] = val;
    };
    res.getHeader = (name) => resHeaders[name.toLowerCase()];
    res.removeHeader = (name) => {
      delete resHeaders[name.toLowerCase()];
    };
    res.getHeaders = () => ({ ...resHeaders });
    res.hasHeader = (name) => Object.prototype.hasOwnProperty.call(resHeaders, name.toLowerCase());
    res.status = (code) => {
      res.statusCode = code;
      return res;
    };
    res.end = (chunk) => {
      res.headersSent = true;
      let parsedBody = chunk ? chunk.toString() : '';
      try {
        parsedBody = parsedBody ? JSON.parse(parsedBody) : null;
      } catch {
        // Leave non-JSON payloads as text
      }
      resolve({ status: res.statusCode, headers: resHeaders, body: parsedBody });
    };
    res.json = (obj) => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(obj));
    };
    res.send = (data) => {
      res.end(data);
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
    });
  });
}

function createValidPlanFixture() {
  const explainer = {
    why_it_works: 'N95 media captures PM2.5 particles.',
    estimated_pm2_5_exposure_reduction_percent: '25% - 35%',
    co2_or_emission_effect: 'Neutral',
    confidence: 'high',
    assumption: 'Proper nose seal.',
  };
  return {
    is_refusal: false,
    refusal_message: '',
    safe_mode_active: true,
    safe_mode_banner: 'Safe mode active.',
    medical_disclaimer: 'Informational only.',
    priority_top_3: [
      { title: 'Mask', action: 'Wear N95', urgency: 'Now', impact_explainer: explainer },
    ],
    morning_evening_routine: {
      best_outdoor_window: '1–3 PM',
      worst_outdoor_window: '6–9 AM',
      slots: [
        {
          time_window: 'Morning',
          title: 'Stay in',
          action: 'Indoor workout',
          impact_explainer: explainer,
        },
      ],
    },
    indoor_air_hacks: {
      ventilation_guidance: 'Short afternoon flush',
      plants_reality_check: 'Minimal PM2.5 removal.',
      items: [
        {
          category: 'diy_low_cost',
          estimated_cost_inr: '₹0',
          title: 'Wet mop',
          action: 'Damp mop daily',
          impact_explainer: explainer,
        },
      ],
    },
    sustainable_alternatives: [
      { domain: 'transport', title: 'Metro', action: 'Take metro', impact_explainer: explainer },
    ],
    community_actions: [
      {
        scale: 'apartment',
        title: 'No burning',
        action: 'Compost leaves',
        impact_explainer: explainer,
      },
    ],
  };
}

describe('API route handlers (success and error cases)', () => {
  const validPlanBody = {
    city: 'New Delhi',
    aqi: 340,
    householdMembers: ['kids'],
    commuteMode: 'metro_rail',
    cookingFuel: 'lpg',
    homeType: 'flat_apartment',
    budget: 'low',
    language: 'en',
  };

  test('GET /api/health and GET /api/meta return expected metadata', async () => {
    const app = appModule.createApp();
    const health = await invokeApp(app, { method: 'GET', url: '/api/health' });
    expect(health.status).toBe(200);
    expect(health.body.status).toBe('ok');

    const meta = await invokeApp(app, { method: 'GET', url: '/api/meta' });
    expect(meta.status).toBe(200);
    expect(meta.body.simulatorActions).toHaveLength(6);
    expect(meta.body.maxChatTurns).toBe(6);
  });

  test('GET /api/geocode handles valid search and invalid query error', async () => {
    const app = appModule.createApp({
      searchLocations: async (q) => ({
        results: [{ displayName: q, latitude: 28.6, longitude: 77.2 }],
        cached: false,
      }),
    });

    const ok = await invokeApp(app, { method: 'GET', url: '/api/geocode?q=Delhi' });
    expect(ok.status).toBe(200);
    expect(ok.body.results[0].displayName).toBe('Delhi');

    const bad = await invokeApp(app, { method: 'GET', url: '/api/geocode?q=A' });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('INVALID_QUERY');
  });

  test('GET /api/aqi returns live data on success, 400 on bad coords, and 503 fallback on failure', async () => {
    const okApp = appModule.createApp({
      fetchLiveAqi: async () => ({ fallbackRequired: false, aqi: 210, pm25: 110, cached: false }),
    });
    const ok = await invokeApp(okApp, { method: 'GET', url: '/api/aqi?lat=28.6&lon=77.2' });
    expect(ok.status).toBe(200);
    expect(ok.body.aqi).toBe(210);

    const bad = await invokeApp(okApp, { method: 'GET', url: '/api/aqi?lat=999&lon=77.2' });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('INVALID_COORDINATES');

    const fallbackApp = appModule.createApp({
      fetchLiveAqi: async () => ({ fallbackRequired: true, cached: false, error: 'Upstream down' }),
    });
    const down = await invokeApp(fallbackApp, { method: 'GET', url: '/api/aqi?lat=28.6&lon=77.2' });
    expect(down.status).toBe(503);
    expect(down.body.fallbackRequired).toBe(true);
  });

  test('POST /api/impact computes score on valid AQI and returns 400 on invalid AQI', async () => {
    const app = appModule.createApp();
    const ok = await invokeApp(app, {
      method: 'POST',
      url: '/api/impact',
      body: { aqi: 250, activeActions: ['wear_n95_mask'] },
    });
    expect(ok.status).toBe(200);
    expect(ok.body.totalReductionPercent).toBe(30);

    const bad = await invokeApp(app, {
      method: 'POST',
      url: '/api/impact',
      body: { aqi: -10 },
    });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('INVALID_AQI');
  });

  test('POST /api/plan returns plan with mocked Gemini and handles validation/upstream errors', async () => {
    const okApp = appModule.createApp({
      generateCleanAirPlan: async () => createValidPlanFixture(),
    });
    const ok = await invokeApp(okApp, { method: 'POST', url: '/api/plan', body: validPlanBody });
    expect(ok.status).toBe(200);
    expect(ok.body.plan.priority_top_3).toHaveLength(1);
    expect(ok.body.aqiStatus.safeMode).toBe(true);

    const badInput = await invokeApp(okApp, {
      method: 'POST',
      url: '/api/plan',
      body: { city: 'X', aqi: 2000 },
    });
    expect(badInput.status).toBe(400);
    expect(badInput.body.code).toBe('VALIDATION_ERROR');

    const failingApp = appModule.createApp({
      generateCleanAirPlan: async () => {
        throw new AppError(502, 'AI service error', { code: 'GEMINI_UPSTREAM_ERROR' });
      },
    });
    const upstreamErr = await invokeApp(failingApp, {
      method: 'POST',
      url: '/api/plan',
      body: validPlanBody,
    });
    expect(upstreamErr.status).toBe(502);
    expect(upstreamErr.body.code).toBe('GEMINI_UPSTREAM_ERROR');
  });

  test('POST /api/chat returns reply with mocked Gemini and returns 400 on empty message', async () => {
    const app = appModule.createApp({
      generateFollowUpReply: async () => ({ reply: 'Run the purifier on medium speed.' }),
    });
    const ok = await invokeApp(app, {
      method: 'POST',
      url: '/api/chat',
      body: {
        message: 'Should I run a purifier all night?',
        language: 'en',
        context: { city: 'Delhi', aqi: 310, householdMembers: ['kids'] },
        history: [],
      },
    });
    expect(ok.status).toBe(200);
    expect(ok.body.reply).toContain('purifier');
    expect(ok.body.safeMode).toBe(true);

    const bad = await invokeApp(app, {
      method: 'POST',
      url: '/api/chat',
      body: { message: ' ', language: 'en' },
    });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('VALIDATION_ERROR');
  });

  test('Unknown /api/* route returns consistent 404 JSON payload', async () => {
    const app = appModule.createApp();
    const notFound = await invokeApp(app, { method: 'GET', url: '/api/nonexistent' });
    expect(notFound.status).toBe(404);
    expect(notFound.body.code).toBe('NOT_FOUND');
  });
});
