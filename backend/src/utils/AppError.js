/**
 * Operational error with an HTTP status and a stable machine-readable code.
 * Anything thrown that is NOT an AppError is treated as an unexpected failure.
 */
class AppError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

module.exports = AppError;
