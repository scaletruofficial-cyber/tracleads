const mongoose = require('../config/mongoose');

const contactSchema = new mongoose.Schema(
  {
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, lowercase: true, trim: true, maxlength: 254 },
    phone: { type: String, trim: true, maxlength: 30 },
    title: { type: String, trim: true, maxlength: 100 },
    notes: { type: String, maxlength: 5000 },
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', default: null },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },

    // "manual", "website", or a platform name such as "shopify". externalId makes platform sync idempotent.
    source: { type: String, trim: true, maxlength: 50, default: 'manual' },
    externalId: { type: String, maxlength: 100 },
  },
  { timestamps: true }
);

contactSchema.index({ workspaceId: 1, createdAt: -1 });
contactSchema.index({ workspaceId: 1, email: 1 });
contactSchema.index(
  { workspaceId: 1, source: 1, externalId: 1 },
  { unique: true, partialFilterExpression: { externalId: { $type: 'string' } } }
);

module.exports = mongoose.model('Contact', contactSchema);
