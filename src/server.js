require('dotenv').config();
const path = require('node:path');
const cors = require('cors');
const express = require('express');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const { HTTP_STATUS, JSON_BODY_LIMIT, STATIC_MAX_AGE_PROD } = require('./config/constants');
const { loadAndValidateEnv } = require('./config/env');
const { createApiRouter } = require('./routes/api');
const { AppError, formatErrorResponse } = require('./utils/errors');

const PUBLIC_DIR = path.resolve(__dirname, '../public');

function createCorsOptions(allowedOrigins) {
  return {
    origin(origin, callback) {
      if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(
        new AppError(HTTP_STATUS.FORBIDDEN, 'Origin not allowed by CORS policy', {
          code: 'CORS_FORBIDDEN',
        })
      );
    },
    methods: ['GET', 'POST'],
  };
}

/**
 * Builds and configures the Express application instance.
 * @param {object} [apiDeps={}] - Optional service overrides for tests
 * @returns {express.Express}
 */
function createApp(apiDeps = {}) {
  const envConfig = loadAndValidateEnv(process.env);
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'default-src': ["'self'"],
          'script-src': ["'self'"],
          'style-src': ["'self'"],
          'img-src': ["'self'", 'data:'],
          'connect-src': ["'self'"],
          'object-src': ["'none'"],
          'base-uri': ["'self'"],
          'frame-ancestors': ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(cors(createCorsOptions(envConfig.corsOrigins)));
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  const generalApiLimiter = rateLimit({
    windowMs: envConfig.rateLimitWindowMs,
    max: envConfig.rateLimitMaxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { xForwardedForHeader: false },
    message: {
      error: 'Rate limit exceeded. Please wait briefly before retrying.',
      code: 'RATE_LIMITED',
    },
  });

  app.use('/api', generalApiLimiter, createApiRouter({ ...apiDeps, envConfig }));

  app.use(
    express.static(PUBLIC_DIR, {
      maxAge: envConfig.isProduction ? STATIC_MAX_AGE_PROD : 0,
    })
  );

  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return next();
    }
    return res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  app.use('/api', (_req, _res, next) => {
    next(new AppError(HTTP_STATUS.NOT_FOUND, 'API endpoint not found.', { code: 'NOT_FOUND' }));
  });

  app.use((err, _req, res, _next) => {
    const { statusCode, body } = formatErrorResponse(err);
    if (statusCode >= HTTP_STATUS.INTERNAL_ERROR && envConfig.nodeEnv !== 'test') {
      process.stderr.write(`[CleanBreath Error] ${err.message}\n`);
    }
    res.status(statusCode).json(body);
  });

  return app;
}

const app = createApp();
app.createApp = createApp;

if (!process.env.VERCEL && require.main === module) {
  const { port } = loadAndValidateEnv(process.env);
  app.listen(port, () => {
    process.stdout.write(`CleanBreath Companion listening on http://localhost:${port}\n`);
  });
}

module.exports = app;
