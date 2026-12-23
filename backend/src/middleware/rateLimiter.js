const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');

// In-memory store: fine for a single instance. Counters reset on restart and are not shared
// across instances; revisit if the app is ever scaled horizontally.
function buildLimiter({ windowMs, limit }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.NODE_ENV === 'test',
    message: { error: { code: 'RATE_LIMITED', message: 'Too many requests. Please try again later.' } },
  });
}

module.exports = {
  generalLimiter: buildLimiter({ windowMs: 60 * 1000, limit: 300 }),
  authLimiter: buildLimiter({ windowMs: 15 * 60 * 1000, limit: 30 }),
  ingestLimiter: buildLimiter({ windowMs: 60 * 1000, limit: 60 }),
  webhookLimiter: buildLimiter({ windowMs: 60 * 1000, limit: 1000 }),
};
