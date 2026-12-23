const mongoose = require('../config/mongoose');
const env = require('../config/env');
const { DEAL_STAGES } = require('../constants/crm');

const dealSchema = new mongoose.Schema(
  {
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    title: { type: String, required: true, trim: true, maxlength: 150 },
    value: { type: Number, min: 0, default: 0 },
    currency: { type: String, uppercase: true, minlength: 3, maxlength: 3, default: env.DEFAULT_CURRENCY },
    stage: { type: String, enum: DEAL_STAGES, default: 'new' },
    expectedCloseDate: { type: Date },
    closedAt: { type: Date, default: null }, // set when the deal enters won or lost
    notes: { type: String, maxlength: 5000 },
    contactId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contact', default: null },
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    closedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    source: { type: String, trim: true, maxlength: 50, default: 'manual' },
    externalId: { type: String, maxlength: 100 },
  },
  { timestamps: true }
);

dealSchema.index({ workspaceId: 1, stage: 1, createdAt: -1 });
dealSchema.index({ workspaceId: 1, closedAt: 1 });
dealSchema.index(
  { workspaceId: 1, source: 1, externalId: 1 },
  { unique: true, partialFilterExpression: { externalId: { $type: 'string' } } }
);

module.exports = mongoose.model('Deal', dealSchema);
