const logger = require('../utils/logger');
const realtime = require('../realtime');
const { activityRepo } = require('../repositories');

// Writes a "system" timeline entry. Never throws: a failed log must not fail the action that caused it.
async function logSystem(workspaceId, { event, relatedTo, actorId = null, summary, metadata }) {
  try {
    const activity = await activityRepo.create(workspaceId, { type: 'system', event, relatedTo, actorId, summary, metadata });
    realtime.emit(workspaceId, 'activity.created', activity);
    return activity;
  } catch (err) {
    logger.error('Failed to record activity', { event, error: err.message });
    return null;
  }
}

module.exports = { logSystem };
