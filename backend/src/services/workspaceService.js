const Workspace = require('../models/Workspace');

const CACHE_TTL_MS = 30 * 1000;
const WRITABLE_SUBSCRIPTIONS = ['trialing', 'active', 'past_due'];
const cache = new Map();

// A trial that has run out is treated as expired without needing a background job.
function effectiveSubscription(workspace) {
  if (workspace.subscriptionStatus === 'trialing' && workspace.trialEndsAt < new Date()) return 'expired';
  return workspace.subscriptionStatus;
}

// Small per-instance cache so the subscription gate does not hit the database on every request.
async function getState(workspaceId) {
  const key = String(workspaceId);
  const hit = cache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.value;

  const ws = await Workspace.findById(workspaceId).select('status subscriptionStatus trialEndsAt').lean();
  const value = ws ? { status: ws.status, subscription: effectiveSubscription(ws) } : null;
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  return value;
}

const invalidate = (workspaceId) => cache.delete(String(workspaceId));
const isWritable = (state) => Boolean(state) && state.status === 'active' && WRITABLE_SUBSCRIPTIONS.includes(state.subscription);

module.exports = { getState, invalidate, isWritable };
