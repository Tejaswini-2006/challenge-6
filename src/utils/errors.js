const { HTTP_STATUS } = require('../config/constants');

/**
 * Operational application error carrying HTTP status, machine-readable code, and optional details.
 */
class AppError extends Error {
  /**
   * @param {number} statusCode
   * @param {string} message
   * @param {object} [options={}]
   * @param {string} [options.code]
   * @param {string[]} [options.details]
   */
  constructor(statusCode, message, options = {}) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode || HTTP_STATUS.INTERNAL_ERROR;
    this.code = options.code || 'INTERNAL_ERROR';
    this.details = options.details;
  }
}

/**
 * Wraps an async Express route handler and forwards rejected promises to Express error middleware.
 * @param {Function} handler
 * @returns {Function}
 */
function asyncHandler(handler) {
  return function wrappedRouteHandler(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

/**
 * Formats an Error or AppError into a consistent API JSON error payload.
 * @param {Error|AppError} err
 * @returns {{ statusCode: number, body: { error: string, code: string, details?: string[] } }}
 */
function formatErrorResponse(err) {
  const statusCode =
    err && Number.isInteger(err.statusCode) ? err.statusCode : HTTP_STATUS.INTERNAL_ERROR;
  const isUnexpectedServerError =
    statusCode >= HTTP_STATUS.INTERNAL_ERROR && !(err instanceof AppError);
  const message = isUnexpectedServerError
    ? 'An unexpected server error occurred. Please try again.'
    : (err && err.message) || 'Request failed.';

  const body = {
    error: message,
    code:
      (err && err.code) ||
      (statusCode >= HTTP_STATUS.INTERNAL_ERROR ? 'INTERNAL_ERROR' : 'BAD_REQUEST'),
  };

  if (err && Array.isArray(err.details) && err.details.length > 0) {
    body.details = err.details;
  }

  return { statusCode, body };
}

module.exports = {
  AppError,
  asyncHandler,
  formatErrorResponse,
};
