const mongoose = require('../config/mongoose');
const { ROLE_VALUES } = require('../constants/roles');

const sessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true },
    role: { type: String, enum: ROLE_VALUES, required: true },

    // Only hashes of refresh tokens are stored. The previous hash enables reuse detection.
    refreshTokenHash: { type: String, required: true },
    previousRefreshTokenHash: { type: String },

    ip: { type: String },
    userAgent: { type: String },

    lastActiveAt: { type: Date, required: true },

    // Hard ceiling; never extended.
    absoluteExpiresAt: { type: Date, required: true },

    // min(now + idle timeout, absoluteExpiresAt). Extended on activity; drives the TTL index.
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

// MongoDB deletes the document shortly after expiresAt (the TTL monitor runs about once a minute).
// Application code ALSO checks expiresAt, so correctness never depends on the monitor.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
sessionSchema.index({ userId: 1, createdAt: 1 });

module.exports = mongoose.model('Session', sessionSchema);
