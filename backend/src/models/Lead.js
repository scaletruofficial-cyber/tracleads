const mongoose = require('../config/mongoose');
const { LEAD_STATUSES } = require('../constants/crm');

const leadSchema = new mongoose.Schema(
  {
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, lowercase: true, trim: true, maxlength: 254 },
    phone: { type: String, trim: true, maxlength: 30 },
    company: { type: String, trim: true, maxlength: 100 },
    source: { type: String, trim: true, maxlength: 50, default: 'manual' },
    status: { type: String, enum: LEAD_STATUSES, default: 'new' },
    value: { type: Number, min: 0, default: 0 },
    notes: { type: String, maxlength: 5000 },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    convertedContactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact' },
  },
  { timestamps: true }
);

leadSchema.index({ workspaceId: 1, status: 1, createdAt: -1 });
leadSchema.index({ workspaceId: 1, createdAt: -1 });

module.exports = mongoose.model('Lead', leadSchema);
