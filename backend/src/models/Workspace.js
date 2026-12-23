const mongoose = require('../config/mongoose');

const workspaceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },

    // Trial / subscription state. Enforced by a gating middleware in a later step.
    subscriptionStatus: {
      type: String,
      enum: ['trialing', 'active', 'past_due', 'canceled', 'expired'],
      default: 'trialing',
    },
    trialEndsAt: { type: Date, required: true },

    // Public lead-capture integration. The secret is stored encrypted (AES-256-GCM), never hashed,
    // because it is needed to verify HMAC signatures.
    ingest: {
      apiKey: { type: String },
      secretEnc: { type: String, select: false },
      allowedOrigins: { type: [String], default: [] },
    },
  },
  { timestamps: true }
);

workspaceSchema.index(
  { 'ingest.apiKey': 1 },
  { unique: true, partialFilterExpression: { 'ingest.apiKey': { $type: 'string' } } }
);

module.exports = mongoose.model('Workspace', workspaceSchema);
