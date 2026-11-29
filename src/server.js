require('dotenv').config();
const path = require('node:path');
const cors = require('cors');
const express = require('express');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const { DEFAULT_PORT } = require('./config/constants');
const { createApiRouter } = require('./routes/api');

const PUBLIC_DIR = path.resolve(__dirname, '../public');

/**
 * Builds and configures the Express application instance.
 * @param {object} [apiDeps={}] - Optional dependency overrides for tests
 * @returns {express.Express}
 */
function createApp(apiDeps = {}) {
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

  const allowedOrigins = (process.env.CORS_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          return callback(null, true);
        }
        if (allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        const err = new Error('Origin not allowed by CORS policy');
        err.statusCode = 403;
        return callback(err);
      },
      methods: ['GET', 'POST'],
    })
  );

  app.use(express.json({ limit: '32kb' }));

  const generalApiLimiter = rateLimit({
    windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 60 * 1000,
    max: Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 60,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { xForwardedForHeader: false },
    message: { error: 'Rate limit exceeded. Please wait briefly before retrying.' },
  });

  app.use('/api', generalApiLimiter, createApiRouter(apiDeps));

  app.use(
    express.static(PUBLIC_DIR, {
      maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0,
    })
  );

  // Fallback for SPA route
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return next();
    }
    return res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  // 404 for unknown API paths
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Centralised error handler (returns clean JSON errors, never leaks stack traces)
  app.use((err, _req, res, _next) => {
    const status = err.statusCode || 500;
    const message =
      status >= 500 && !err.statusCode
        ? 'An unexpected server error occurred. Please try again.'
        : err.message || 'Request failed.';

    if (status >= 500) {
      console.error('[CleanBreath Error]', err.message);
    }

    res.status(status).json({ error: message });
  });

  return app;
}

const app = createApp();
app.createApp = createApp;

if (!process.env.VERCEL && require.main === module) {
  const port = Number(process.env.PORT) || DEFAULT_PORT;
  app.listen(port, () => {
    console.info(`CleanBreath Companion listening on http://localhost:${port}`);
  });
}

module.exports = app;
