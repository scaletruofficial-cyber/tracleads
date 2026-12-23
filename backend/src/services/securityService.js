const SecurityEvent = require('../models/SecurityEvent');
const logger = require('../utils/logger');

// Records an app-level security signal. Never throws: logging must not break the request.
async function log(type, { req, ip, userAgent, workspaceId, userId, severity = 'warning', metadata } = {}) {
  try {
    await SecurityEvent.create({
      type,
      severity,
      workspaceId,
      userId,
      ip: ip || req?.ip,
      userAgent: (userAgent || req?.get?.('user-agent') || '').slice(0, 300),
      metadata,
    });
  } catch (err) {
    logger.error('Failed to record security event', { type, error: err.message });
  }
}

module.exports = { log };
