const logger = require('../utils/logger');
const realtime = require('../realtime');
const { userRepo, notificationRepo } = require('../repositories');

const unreadCount = (workspaceId, userId) => notificationRepo.count(workspaceId, { userId, readAt: null });

/**
 * Creates in-app notifications for the given users.
 *   category   assignment | task | deal | team (a user can switch a category off)
 *   dedupeKey  optional; the same key never notifies the same user twice
 * The person who caused the event (actorId) is never notified about their own action.
 * Never throws: a failed notification must not fail the action that caused it.
 */
async function notify(workspaceId, { recipients, category, type, message, entity, actorId = null, dedupeKey }) {
  try {
    const ids = [...new Set(recipients.filter(Boolean).map(String))].filter((id) => id !== String(actorId));
    if (!ids.length) return;

    const users = await userRepo.find(workspaceId, { _id: { $in: ids }, status: 'active' }).select('notificationPrefs');
    for (const user of users) {
      if (user.notificationPrefs?.[category] === false) continue;
      if (dedupeKey && (await notificationRepo.count(workspaceId, { userId: user._id, dedupeKey }))) continue;

      let notification;
      try {
        notification = await notificationRepo.create(workspaceId, { userId: user._id, category, type, message, entity, actorId, dedupeKey });
      } catch (err) {
        if (err.code === 11000) continue; // lost a race with an identical event
        throw err;
      }
      realtime.emitToUser(user.id, 'notification.created', { notification, unreadCount: await unreadCount(workspaceId, user._id) });
    }
  } catch (err) {
    logger.error('Failed to create notification', { type, error: err.message });
  }
}

module.exports = { notify, unreadCount };
