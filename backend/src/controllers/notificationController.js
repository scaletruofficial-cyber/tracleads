const realtime = require('../realtime');
const { notFound } = require('./crudFactory');
const { notificationRepo, userRepo } = require('../repositories');
const { unreadCount } = require('../services/notificationService');

// Notifications are personal: every query is scoped to the workspace AND the signed-in user.
const mine = (req, extra = {}) => ({ userId: req.auth.userId, ...extra });

async function list(req, res) {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
  const filter = mine(req, req.query.unread === 'true' ? { readAt: null } : {});

  const [data, total, unread] = await Promise.all([
    notificationRepo.find(req.workspaceId, filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
    notificationRepo.count(req.workspaceId, filter),
    unreadCount(req.workspaceId, req.auth.userId), // across ALL notifications, not just this page
  ]);
  res.json({ data, meta: { page, limit, total, unread } });
}

async function count(req, res) {
  res.json({ data: { unread: await unreadCount(req.workspaceId, req.auth.userId) } });
}

// Keeps the user's other open devices in step.
async function broadcastRead(req, payload) {
  realtime.emitToUser(req.auth.userId, 'notification.read', { ...payload, unreadCount: await unreadCount(req.workspaceId, req.auth.userId) });
}

async function markRead(req, res) {
  const existing = await notificationRepo.findOne(req.workspaceId, mine(req, { _id: req.params.id }));
  if (!existing) throw notFound('notification');
  if (!existing.readAt) {
    existing.readAt = new Date();
    await existing.save();
  }
  await broadcastRead(req, { id: existing.id });
  res.json({ data: existing });
}

async function markAllRead(req, res) {
  const result = await notificationRepo.model.updateMany(
    { workspaceId: req.workspaceId, userId: req.auth.userId, readAt: null },
    { $set: { readAt: new Date() } }
  );
  await broadcastRead(req, { all: true });
  res.json({ data: { updated: result.modifiedCount } });
}

async function getPreferences(req, res) {
  const user = await userRepo.findById(req.workspaceId, req.auth.userId).select('notificationPrefs');
  res.json({ data: user.notificationPrefs });
}

async function updatePreferences(req, res) {
  const set = Object.fromEntries(Object.entries(req.body).map(([k, v]) => [`notificationPrefs.${k}`, v]));
  const user = await userRepo.updateById(req.workspaceId, req.auth.userId, { $set: set });
  res.json({ data: user.notificationPrefs });
}

module.exports = { list, count, markRead, markAllRead, getPreferences, updatePreferences };
