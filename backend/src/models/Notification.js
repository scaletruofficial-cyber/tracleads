const mongoose = require('../config/mongoose');
const { NOTIFICATION_CATEGORIES, RELATED_KINDS } = require('../constants/crm');

// One row per recipient. Read state lives here, so it is consistent across sessions and devices.
const notificationSchema = new mongoose.Schema(
  {
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    category: { type: String, enum: NOTIFICATION_CATEGORIES, required: true },
    type: { type: String, required: true, maxlength: 60 },
    message: { type: String, required: true, maxlength: 300 },
    entity: {
      kind: { type: String, enum: [...RELATED_KINDS, 'task', 'invite'] },
      id: { type: mongoose.Schema.Types.ObjectId },
      _id: false,
    },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    // Prevents duplicates when the same event is delivered twice (e.g. the reminder scan runs again).
    dedupeKey: { type: String, maxlength: 200 },
    readAt: { type: Date, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

notificationSchema.index({ workspaceId: 1, userId: 1, createdAt: -1 });
notificationSchema.index({ workspaceId: 1, userId: 1, readAt: 1 });
notificationSchema.index(
  { workspaceId: 1, userId: 1, dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } }
);
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 }); // history kept 90 days

module.exports = mongoose.model('Notification', notificationSchema);
