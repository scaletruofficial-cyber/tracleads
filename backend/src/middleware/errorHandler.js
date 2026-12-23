const AppError = require('../utils/AppError');
const logger = require('../utils/logger');
const env = require('../config/env');
const { captureException } = require('../config/sentry');

function notFound(req, res, next) {
  next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found.`));
}

// Converts known library errors into AppErrors; anything else becomes a generic 500.
function normalize(err) {
  if (err instanceof AppError) return err;

  if (err.type === 'entity.parse.failed') {
    return new AppError(400, 'INVALID_JSON', 'Request body contains invalid JSON.');
  }
  if (err.type === 'entity.too.large') {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large.');
  }
  if (err.name === 'ValidationError' && err.errors) {
    const details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return new AppError(400, 'VALIDATION_ERROR', 'Invalid request data.', details);
  }
  if (err.name === 'CastError') {
    return new AppError(400, 'INVALID_ID', `Invalid value for "${err.path}".`);
  }
  if (err.code === 11000) {
    return new AppError(409, 'DUPLICATE', 'A record with these details already exists.');
  }

  return new AppError(500, 'INTERNAL_ERROR', 'An unexpected error occurred.');
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const error = normalize(err);

  if (error.statusCode >= 500) {
    logger.error(`${req.method} ${req.originalUrl} failed`, { error: err.stack || err.message });
    captureException(err, { method: req.method, url: req.originalUrl, workspaceId: req.workspaceId });
  }

  const body = { code: error.code, message: error.message };
  if (error.details) body.details = error.details;
  if (!env.isProduction && error.statusCode >= 500) body.debug = err.message;

  res.status(error.statusCode).json({ error: body });
}

module.exports = { notFound, errorHandler };
