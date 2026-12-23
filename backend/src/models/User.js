const mongoose = require('../config/mongoose');
const { ROLE_VALUES, ROLES } = require('../constants/roles');

const userSchema = new mongoose.Schema(
  {
    workspaceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Workspace', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },

    // Globally unique in V1: login is by email alone, so one email belongs to one workspace.
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },

    role: { type: String, enum: ROLE_VALUES, default: ROLES.VIEWER },
    status: { type: String, enum: ['active', 'disabled'], default: 'active' },
    emailVerified: { type: Boolean, default: false },

    // Progressive login backoff
    failedLoginCount: { type: Number, default: 0 },
    lockUntil: { type: Date },
    lastLoginAt: { type: Date },

    // In-app notification categories this user wants. The server enforces these when creating notifications.
    notificationPrefs: {
      assignment: { type: Boolean, default: true },
      task: { type: Boolean, default: true },
      deal: { type: Boolean, default: true },
      team: { type: Boolean, default: true },
      _id: false,
    },

    // Login risk signals: hashed user agents and IP prefixes seen on previous logins (newest 10).
    knownDevices: { type: [String], default: [] },
    knownIpPrefixes: { type: [String], default: [] },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);
