const env = require('./env');

let Sentry = null;

// Optional: error tracking is enabled only when SENTRY_DSN is set.
if (env.SENTRY_DSN) {
  Sentry = require('@sentry/node');
  Sentry.init({ dsn: env.SENTRY_DSN, environment: env.NODE_ENV, sendDefaultPii: false });
}

function captureException(err, context) {
  if (Sentry) Sentry.captureException(err, context ? { extra: context } : undefined);
}

module.exports = { captureException };
