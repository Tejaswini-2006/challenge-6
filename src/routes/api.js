import express from 'express';
import rateLimit from 'express-rate-limit';
import {
  ALLOWED_BUDGETS,
  ALLOWED_COMMUTE_MODES,
  ALLOWED_COOKING_FUELS,
  ALLOWED_HOME_TYPES,
  ALLOWED_HOUSEHOLD_MEMBERS,
  ALLOWED_LANGUAGES,
  AQI_CATEGORIES,
  MAX_CHAT_TURNS,
  SIMULATOR_ACTIONS,
} from '../config/constants.js';
import { evaluateAqiStatus } from '../services/aqiService.js';
import { generateCleanAirPlan, generateFollowUpReply } from '../services/geminiService.js';
import { calculateExposureImpact } from '../services/impactService.js';
import { fetchLiveAqi, searchLocations } from '../services/openMeteoService.js';
import {
  validateChatRequest,
  validateCoordinates,
  validateGeocodeQuery,
  validatePlanRequest,
} from '../utils/validation.js';

/**
 * Creates the Express API router with optional service overrides for testing.
 * @param {object} [deps={}]
 * @returns {express.Router}
 */
export function createApiRouter(deps = {}) {
  const router = express.Router();

  const geocodeFn = deps.searchLocations || searchLocations;
  const liveAqiFn = deps.fetchLiveAqi || fetchLiveAqi;
  const planFn = deps.generateCleanAirPlan || generateCleanAirPlan;
  const chatFn = deps.generateFollowUpReply || generateFollowUpReply;

  const aiLimiter = rateLimit({
    windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 60 * 1000,
    max: Math.max(5, Math.min(30, Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 15)),
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'Too many AI requests right now. Please wait a minute and try again.',
    },
  });

  router.get('/health', (_req, res) => {
    const key = process.env.GEMINI_API_KEY;
    res.json({
      status: 'ok',
      geminiConfigured: Boolean(key && key !== 'your_gemini_api_key_here'),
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

  router.get('/geocode', async (req, res, next) => {
    try {
      const check = validateGeocodeQuery(req.query.q);
      if (!check.valid) {
        return res.status(400).json({ error: check.error });
      }
      const data = await geocodeFn(check.query);
      return res.json(data);
    } catch (error) {
      return next(error);
    }
  });

  router.get('/aqi', async (req, res, next) => {
    try {
      const check = validateCoordinates(req.query.lat, req.query.lon);
      if (!check.valid) {
        return res.status(400).json({ error: check.error });
      }
      const data = await liveAqiFn(check.lat, check.lon);
      if (data.fallbackRequired) {
        return res.status(503).json(data);
      }
      return res.json(data);
    } catch (error) {
      return next(error);
    }
  });

  router.post('/impact', (req, res) => {
    const aqi = Number(req.body?.aqi);
    if (!Number.isFinite(aqi) || aqi < 0 || aqi > 999) {
      return res.status(400).json({ error: 'Valid AQI (0–999) is required.' });
    }
    const pm25 =
      req.body?.pm25 !== undefined && req.body?.pm25 !== null ? Number(req.body.pm25) : null;
    const activeActions = Array.isArray(req.body?.activeActions) ? req.body.activeActions : [];
    const outdoorHours = req.body?.outdoorHours !== undefined ? Number(req.body.outdoorHours) : 2;

    const result = calculateExposureImpact({
      aqi,
      pm25,
      activeActions,
      outdoorHours,
    });
    return res.json(result);
  });

  router.post('/plan', aiLimiter, async (req, res, next) => {
    try {
      const validation = validatePlanRequest(req.body);
      if (!validation.valid) {
        return res.status(400).json({
          error: validation.errors.join(' '),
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

      return res.json({
        plan,
        aqiStatus,
        baselineImpact,
      });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/chat', aiLimiter, async (req, res, next) => {
    try {
      const validation = validateChatRequest(req.body);
      if (!validation.valid) {
        return res.status(400).json({
          error: validation.errors.join(' '),
          details: validation.errors,
        });
      }

      const chatData = validation.data;
      const aqiStatus = evaluateAqiStatus(chatData.context.aqi, chatData.context.householdMembers);
      const result = await chatFn(chatData, aqiStatus);

      return res.json({
        reply: result.reply,
        safeMode: aqiStatus.safeMode,
      });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
