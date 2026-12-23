const mongoose = require('../config/mongoose');
const { MANUAL_ACTIVITY_TYPES, RELATED_KINDS } = require('../constants/crm');

// A timeline entry on a lead, contact, company or deal. People log notes, calls, meetings, emails and
// follow-ups; the server writes "system" entries for meaningful changes (created, stage changed, ...).
const activitySchema = new mongoose.Schema(
  {
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    type: { type: String, enum: [...MANUAL_ACTIVITY_TYPES, 'system'], required: true },
    summary: { type: String, required: true, trim: true, maxlength: 200 },
    body: { type: String, maxlength: 5000 },
    relatedTo: {
      kind: { type: String, enum: RELATED_KINDS, required: true },
      id: { type: mongoose.Schema.Types.ObjectId, required: true },
      _id: false,
    },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    occurredAt: { type: Date, default: Date.now },
    // For future follow-ups and meetings: these appear on the calendar.
    scheduledAt: { type: Date, default: null },
    // System entries only: machine-readable event name and details, e.g. { from: 'new', to: 'qualified' }.
    event: { type: String, maxlength: 60 },
    metadata: { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: true }
);

activitySchema.index({ workspaceId: 1, occurredAt: -1 });
activitySchema.index({ workspaceId: 1, 'relatedTo.kind': 1, 'relatedTo.id': 1, occurredAt: -1 });
activitySchema.index({ workspaceId: 1, scheduledAt: 1 });

module.exports = mongoose.model('Activity', activitySchema);
