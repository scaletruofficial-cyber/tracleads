const mongoose = require('../config/mongoose');
const { TASK_TYPES, TASK_STATUSES, TASK_PRIORITIES, RELATED_KINDS } = require('../constants/crm');

// Tasks double as calendar entries: anything with a dueAt appears on the calendar.
// dueAt is a full timestamp. When hasDueTime is false only the date part is meaningful (the client sends
// YYYY-MM-DD, stored as 00:00 UTC) and the task is treated as due until the end of that day.
const taskSchema = new mongoose.Schema(
  {
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    title: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, maxlength: 5000 },
    type: { type: String, enum: TASK_TYPES, default: 'task' },
    status: { type: String, enum: TASK_STATUSES, default: 'todo' },
    priority: { type: String, enum: TASK_PRIORITIES, default: 'normal' },
    dueAt: { type: Date, default: null },
    hasDueTime: { type: Boolean, default: false },
    endAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    relatedTo: {
      kind: { type: String, enum: RELATED_KINDS },
      id: { type: mongoose.Schema.Types.ObjectId },
      _id: false,
    },
  },
  { timestamps: true }
);

taskSchema.index({ workspaceId: 1, dueAt: 1 });
taskSchema.index({ workspaceId: 1, status: 1 });
taskSchema.index({ workspaceId: 1, 'relatedTo.kind': 1, 'relatedTo.id': 1 });

module.exports = mongoose.model('Task', taskSchema);
