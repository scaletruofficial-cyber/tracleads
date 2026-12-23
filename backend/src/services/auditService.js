const AuditLog = require('../models/AuditLog');
const logger = require('../utils/logger');

// Records a sensitive action performed by an authenticated user. Never throws.
async function record(req, action, { targetType, targetId, metadata } = {}) {
  try {
    await AuditLog.create({
      workspaceId: req.auth.workspaceId,
      userId: req.auth.userId,
      action,
      targetType,
      targetId: targetId ? String(targetId) : undefined,
      metadata,
      ip: req.ip,
    });
  } catch (err) {
    logger.error('Failed to write audit log', { action, error: err.message });
  }
}

module.exports = { record };
