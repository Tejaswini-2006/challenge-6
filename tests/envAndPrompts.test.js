const { loadAndValidateEnv, requireGeminiApiKey } = require('../src/config/env');
const {
  buildChatContents,
  buildPlanUserPrompt,
  getChatSystemPrompt,
  getPlanSystemPrompt,
} = require('../src/prompts/promptBuilder');

describe('Environment validation', () => {
  test('loadAndValidateEnv applies safe defaults when optional vars are omitted', () => {
    const cfg = loadAndValidateEnv({});
    expect(cfg.port).toBe(8080);
    expect(cfg.nodeEnv).toBe('development');
    expect(cfg.isGeminiConfigured).toBe(false);
    expect(cfg.corsOrigins).toEqual([]);
  });

  test('loadAndValidateEnv rejects invalid PORT, NODE_ENV, CORS_ORIGINS, and CACHE_TTL_MS', () => {
    expect(() => loadAndValidateEnv({ PORT: '99999' })).toThrow(/PORT/);
    expect(() => loadAndValidateEnv({ NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
    expect(() => loadAndValidateEnv({ CORS_ORIGINS: 'not-a-valid-url' })).toThrow(/CORS_ORIGINS/);
    expect(() => loadAndValidateEnv({ CACHE_TTL_MS: '-5' })).toThrow(/CACHE_TTL_MS/);
  });

  test('requireGeminiApiKey throws 503 AppError when missing or placeholder', () => {
    expect(() => requireGeminiApiKey({})).toThrow(/GEMINI_API_KEY/);
    expect(() => requireGeminiApiKey({ GEMINI_API_KEY: 'your_gemini_api_key_here' })).toThrow(
      /GEMINI_API_KEY/
    );
    expect(requireGeminiApiKey({ GEMINI_API_KEY: 'real-key' })).toBe('real-key');
  });
});

describe('Prompt builder', () => {
  const sampleProfile = {
    city: 'Pune',
    aqi: 195,
    pm25: 102.4,
    pm10: 170,
    householdMembers: ['kids', 'elderly'],
    commuteMode: 'metro_rail',
    cookingFuel: 'lpg',
    homeType: 'flat_apartment',
    budget: 'medium',
    language: 'mr',
    notes: 'School bus at 7:45 AM',
  };
  const sampleStatus = {
    aqi: 195,
    category: { label: 'Unhealthy' },
    safeMode: true,
    vulnerablePresent: true,
  };

  test('getPlanSystemPrompt loads non-empty instructions with safety rules', () => {
    const prompt = getPlanSystemPrompt();
    expect(prompt.length).toBeGreaterThan(200);
    expect(prompt).toContain('USER_INPUT_JSON');
  });

  test('buildPlanUserPrompt wraps user profile inside delimiters and sets requested language', () => {
    const prompt = buildPlanUserPrompt(sampleProfile, sampleStatus);
    expect(prompt).toContain('<USER_INPUT_JSON>');
    expect(prompt).toContain('</USER_INPUT_JSON>');
    expect(prompt).toContain('Marathi');
    expect(prompt).toContain('"city": "Pune"');
  });

  test('getChatSystemPrompt and buildChatContents structure context and history', () => {
    const sys = getChatSystemPrompt('hi');
    expect(sys).toContain('Hindi');
    expect(sys).toContain('USER_INPUT_JSON');

    const contents = buildChatContents(
      {
        message: 'Can we open windows at 2 PM?',
        language: 'hi',
        context: sampleProfile,
        history: [
          { role: 'user', content: 'Previous question' },
          { role: 'assistant', content: 'Previous answer' },
        ],
      },
      sampleStatus
    );
    expect(contents).toHaveLength(3);
    expect(contents[0].role).toBe('user');
    expect(contents[1].role).toBe('model');
    expect(contents[2].parts[0].text).toContain('Can we open windows at 2 PM?');
  });
});
