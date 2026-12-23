const AppError = require('../utils/AppError');
const workspaceService = require('../services/workspaceService');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Suspended workspaces are locked out entirely; expired or canceled ones become read-only.
async function subscriptionGate(req, res, next) {
  const state = await workspaceService.getState(req.workspaceId);

  if (!state || state.status !== 'active') {
    return next(new AppError(403, 'WORKSPACE_SUSPENDED', 'This workspace is suspended.'));
  }
  if (!SAFE_METHODS.has(req.method) && !workspaceService.isWritable(state)) {
    return next(new AppError(402, 'SUBSCRIPTION_REQUIRED', 'Your trial or subscription has ended. Upgrade to make changes.'));
  }
  next();
}

module.exports = subscriptionGate;
