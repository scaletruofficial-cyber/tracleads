const crypto = require('crypto');
const Token = require('../models/Token');
const { hashToken } = require('./tokenService');

// Issues a random single-use token and stores only its hash. Replaces any earlier token
// of the same type for the same user (or invited email).
async function issue({ type, ttlMs, userId, workspaceId, email, role, invitedBy }) {
  await Token.deleteMany({ type, ...(userId ? { userId } : { email, workspaceId }) });

  const raw = crypto.randomBytes(32).toString('base64url');
  await Token.create({
    type,
    tokenHash: hashToken(raw),
    expiresAt: new Date(Date.now() + ttlMs),
    userId,
    workspaceId,
    email,
    role,
    invitedBy,
  });
  return raw;
}

// Atomically validates and deletes the token. Returns the token document, or null.
async function consume(type, raw) {
  if (typeof raw !== 'string' || raw.length > 200) return null;
  return Token.findOneAndDelete({ type, tokenHash: hashToken(raw), expiresAt: { $gt: new Date() } });
}

module.exports = { issue, consume };
