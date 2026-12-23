const mongoose = require('../config/mongoose');

// One-time tokens: email verification, password reset and team invites. Only hashes are stored.
const tokenSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['verify_email', 'reset_password', 'invite'], required: true },
    tokenHash: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true },

    userId: { type: mongoose.Schema.Types.ObjectId },
    workspaceId: { type: mongoose.Schema.Types.ObjectId },

    // Invites only (the invited user does not exist yet)
    email: { type: String, lowercase: true },
    role: { type: String },
    invitedBy: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

tokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('Token', tokenSchema);
