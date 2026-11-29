const express = require('express');
const rateLimit = require('express-rate-limit');
const {
  ALLOWED_BUDGETS,
  ALLOWED_COMMUTE_MODES,
  ALLOWED_COOKING_FUELS,
  ALLOWED_HOME_TYPES,
  ALLOWED_HOUSEHOLD_MEMBERS,
  ALLOWED_LANGUAGES,
  AQI_CATEGORIES,
  DEFAULT_OUTDOOR_HOURS,
  HTTP_STATUS,
  MAX_CHAT_TURNS,
  SIMULATOR_ACTIONS,
  VALIDATION_LIMITS,
} = require('../config/constants');
const { loadAndValidateEnv } = require('../config/env');
const { evaluateAqiStatus } = require('../services/aqiService');
const { generateCleanAirPlan, generateFollowUpReply } = require('../services/geminiService');
const { calculateExposureImpact } = require('../services/impactService');
const { fetchLiveAqi, searchLocations } = require('../services/openMeteoService');
const { AppError, asyncHandler } = require('../utils/errors');
const {
  validateChatRequest,
  validateCoordinates,
  validateGeocodeQuery,
  validatePlanRequest,
} = require('../utils/validation');

/**
 * Creates the Express API router with optional service overrides for testing.
 * @param {object} [deps={}]
 * @param {Function} [deps.searchLocations]
 * @param {Function} [deps.fetchLiveAqi]
 * @param {Function} [deps.generateCleanAirPlan]
 * @param {Function} [deps.generateFollowUpReply]
 * @param {object} [deps.envConfig]
 * @returns {express.Router}
 */
function createApiRouter(deps = {}) {
  const router = express.Router();
  const envConfig = deps.envConfig || loadAndValidateEnv(process.env);

  const geocodeFn = deps.searchLocations || searchLocations;
  const liveAqiFn = deps.fetchLiveAqi || fetchLiveAqi;
  const planFn = deps.generateCleanAirPlan || generateCleanAirPlan;
  const chatFn = deps.generateFollowUpReply || generateFollowUpReply;

  const aiLimiter = rateLimit({
    windowMs: envConfig.rateLimitWindowMs,
    max: envConfig.aiRateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { xForwardedForHeader: false },
    message: {
      error: 'Too many AI requests right now. Please wait a minute and try again.',
      code: 'RATE_LIMITED',
    },
  });

  router.get('/health', (_req, res) => {
    const runtimeEnv = loadAndValidateEnv(process.env);
    res.json({
      status: 'ok',
      geminiConfigured: runtimeEnv.isGeminiConfigured,
      timestamp: new Date().toISOString(),
    });
  });

  router.get('/meta', (_req, res) => {
    res.json({
      languages: ALLOWED_LANGUAGES,
      householdMembers: ALLOWED_HOUSEHOLD_MEMBERS,
      commuteModes: ALLOWED_COMMUTE_MODES,
      cookingFuels: ALLOWED_COOKING_FUELS,
      homeTypes: ALLOWED_HOME_TYPES,
      budgets: ALLOWED_BUDGETS,
      aqiCategories: AQI_CATEGORIES,
      simulatorActions: Object.values(SIMULATOR_ACTIONS),
      maxChatTurns: MAX_CHAT_TURNS,
    });
  });

  router.get(
    '/geocode',
    asyncHandler(async (req, res) => {
      const check = validateGeocodeQuery(req.query.q);
      if (!check.valid) {
        throw new AppError(HTTP_STATUS.BAD_REQUEST, check.error, { code: 'INVALID_QUERY' });
      }
      const data = await geocodeFn(check.query);
      res.json(data);
    })
  );

  router.get(
    '/aqi',
    asyncHandler(async (req, res) => {
      const check = validateCoordinates(req.query.lat, req.query.lon);
      if (!check.valid) {
        throw new AppError(HTTP_STATUS.BAD_REQUEST, check.error, { code: 'INVALID_COORDINATES' });
      }
      const data = await liveAqiFn(check.lat, check.lon);
      if (data.fallbackRequired) {
        return res.status(HTTP_STATUS.SERVICE_UNAVAILABLE).json({
          ...data,
          code: 'LIVE_AQI_UNAVAILABLE',
        });
      }
      return res.json(data);
    })
  );

  router.post('/impact', (req, res) => {
    const aqi = Number(req.body?.aqi);
    if (
      !Number.isFinite(aqi) ||
      aqi < VALIDATION_LIMITS.MIN_AQI ||
      aqi > VALIDATION_LIMITS.MAX_AQI
    ) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        `Valid AQI (${VALIDATION_LIMITS.MIN_AQI}–${VALIDATION_LIMITS.MAX_AQI}) is required.`,
        { code: 'INVALID_AQI' }
      );
    }

    const pm25 =
      req.body?.pm25 !== undefined && req.body?.pm25 !== null ? Number(req.body.pm25) : null;
    const activeActions = Array.isArray(req.body?.activeActions) ? req.body.activeActions : [];
    const outdoorHours =
      req.body?.outdoorHours !== undefined ? Number(req.body.outdoorHours) : DEFAULT_OUTDOOR_HOURS;

    res.json(
      calculateExposureImpact({
        aqi,
        pm25,
        activeActions,
        outdoorHours,
      })
    );
  });

  router.post(
    '/plan',
    aiLimiter,
    asyncHandler(async (req, res) => {
      const validation = validatePlanRequest(req.body);
      if (!validation.valid) {
        throw new AppError(HTTP_STATUS.BAD_REQUEST, validation.errors.join(' '), {
          code: 'VALIDATION_ERROR',
          details: validation.errors,
        });
      }

      const profile = validation.data;
      const aqiStatus = evaluateAqiStatus(profile.aqi, profile.householdMembers);
      const plan = await planFn(profile, aqiStatus);
      const baselineImpact = calculateExposureImpact({
        aqi: profile.aqi,
        pm25: profile.pm25,
        activeActions: [],
      });

      res.json({
        plan,
        aqiStatus,
        baselineImpact,
      });
    })
  );

  router.post(
    '/chat',
    aiLimiter,
    asyncHandler(async (req, res) => {
      const validation = validateChatRequest(req.body);
      if (!validation.valid) {
        throw new AppError(HTTP_STATUS.BAD_REQUEST, validation.errors.join(' '), {
          code: 'VALIDATION_ERROR',
          details: validation.errors,
        });
      }

      const chatData = validation.data;
      const aqiStatus = evaluateAqiStatus(chatData.context.aqi, chatData.context.householdMembers);
      const result = await chatFn(chatData, aqiStatus);

      res.json({
        reply: result.reply,
        safeMode: aqiStatus.safeMode,
      });
    })
  );

  return router;
}

module.exports = { createApiRouter };
