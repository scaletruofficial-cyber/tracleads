const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const mongoose = require('./config/mongoose');
const env = require('./config/env');
const routes = require('./routes');
const { generalLimiter } = require('./middleware/rateLimiter');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();

// Required behind a reverse proxy so req.ip (and therefore rate limiting) uses the real client IP.
app.set('trust proxy', env.TRUST_PROXY);
app.disable('x-powered-by');

app.use(helmet());

// Health check sits before the rate limiter so uptime monitors are never throttled.
app.get('/api/health', (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  res.status(dbConnected ? 200 : 503).json({
    status: dbConnected ? 'ok' : 'degraded',
    uptimeSeconds: Math.round(process.uptime()),
    database: dbConnected ? 'connected' : 'disconnected',
  });
});

app.use(generalLimiter);

// rawBody is kept for HMAC verification on the ingest and webhook endpoints.
app.use(
  express.json({
    limit: '100kb',
    verify: (req, res, buf) => {
      req.rawBody = buf;
    },
  })
);

// Public lead capture has its own CORS policy (any site; per-workspace Origin allow-list), so it is
// mounted before the strict app-wide CORS below.
app.use('/api/ingest', require('./routes/ingestRoutes'));

app.use(cors({ origin: env.corsOrigins }));
app.use('/api', routes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
