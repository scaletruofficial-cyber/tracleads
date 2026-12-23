const mongoose = require('../config/mongoose');

// A connected e-commerce / external platform. secretEnc holds the platform's webhook signing secret.
const integrationSchema = new mongoose.Schema(
  {
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    platform: { type: String, required: true },
    label: { type: String, trim: true, maxlength: 100 },
    secretEnc: { type: String, required: true, select: false },
    status: { type: String, enum: ['active', 'disabled'], default: 'active' },
    lastEventAt: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Integration', integrationSchema);
