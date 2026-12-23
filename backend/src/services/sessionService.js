const Session = require('../models/Session');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const tokens = require('./tokenService');
const events = require('../utils/events');

// Activity only extends a session if the last extension was at least this long ago.
// This avoids a database write on every single request.
const TOUCH_THROTTLE_MS = 60 * 1000;

function computeExpiry(nowMs, absoluteExpiresAt) {
  return new Date(Math.min(nowMs + env.SESSION_IDLE_TTL_SECONDS * 1000, absoluteExpiresAt.getTime()));
}

// Keeps only the newest SESSION_MAX_CONCURRENT active sessions for a user.
async function enforceSessionCap(userId) {
  const active = await Session.find({ userId, expiresAt: { $gt: new Date() } })
    .sort({ createdAt: 1 })
    .select('_id')
    .lean();

  const excess = active.length - env.SESSION_MAX_CONCURRENT;
  if (excess > 0) {
    const oldestIds = active.slice(0, excess).map((s) => s._id);
    await Session.deleteMany({ _id: { $in: oldestIds } });
  }
}

async function createSession({ user, ip, userAgent }) {
  const nowMs = Date.now();
  const secret = tokens.generateRefreshSecret();
  const absoluteExpiresAt = new Date(nowMs + env.SESSION_ABSOLUTE_TTL_SECONDS * 1000);

  const session = await Session.create({
    userId: user._id,
    workspaceId: user.workspaceId,
    role: user.role,
    refreshTokenHash: tokens.hashToken(secret),
    ip,
    userAgent,
    lastActiveAt: new Date(nowMs),
    absoluteExpiresAt,
    expiresAt: computeExpiry(nowMs, absoluteExpiresAt),
  });

  await enforceSessionCap(user._id);

  return { session, refreshToken: tokens.buildRefreshToken(session.id, secret) };
}

// Returns the session if it exists and has not expired (idle or absolute); otherwise null.
async function getActiveSession(sessionId) {
  if (typeof sessionId !== 'string' || !tokens.OBJECT_ID_PATTERN.test(sessionId)) return null;
  return Session.findOne({ _id: sessionId, expiresAt: { $gt: new Date() } });
}

// Extends the idle window, throttled. Never extends beyond absoluteExpiresAt.
async function touchSession(session) {
  const nowMs = Date.now();
  if (nowMs - session.lastActiveAt.getTime() < TOUCH_THROTTLE_MS) return;

  await Session.updateOne(
    { _id: session._id, expiresAt: { $gt: new Date(nowMs) } },
    { $set: { lastActiveAt: new Date(nowMs), expiresAt: computeExpiry(nowMs, session.absoluteExpiresAt) } }
  );
}

/**
 * Validates a refresh token and rotates it. Presenting an already-rotated token is treated
 * as theft: the whole session is destroyed.
 */
async function rotateRefreshToken(refreshToken) {
  const parsed = tokens.parseRefreshToken(refreshToken);
  if (!parsed) throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid refresh token.');

  const session = await Session.findById(parsed.sessionId);
  if (!session || session.expiresAt <= new Date()) {
    throw new AppError(401, 'SESSION_EXPIRED', 'Your session has expired. Please sign in again.');
  }

  const presentedHash = tokens.hashToken(parsed.secret);

  if (!tokens.safeEqual(presentedHash, session.refreshTokenHash)) {
    if (session.previousRefreshTokenHash && tokens.safeEqual(presentedHash, session.previousRefreshTokenHash)) {
      await revokeSession(session._id);
      throw new AppError(401, 'REFRESH_TOKEN_REUSED', 'Session revoked for security reasons. Please sign in again.');
    }
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid refresh token.');
  }

  const nowMs = Date.now();
  const newSecret = tokens.generateRefreshSecret();

  // Atomic: if two requests present the same token simultaneously, only one wins.
  const rotated = await Session.findOneAndUpdate(
    { _id: session._id, refreshTokenHash: session.refreshTokenHash, expiresAt: { $gt: new Date(nowMs) } },
    {
      $set: {
        refreshTokenHash: tokens.hashToken(newSecret),
        previousRefreshTokenHash: session.refreshTokenHash,
        lastActiveAt: new Date(nowMs),
        expiresAt: computeExpiry(nowMs, session.absoluteExpiresAt),
      },
    },
    { new: true }
  );

  if (!rotated) throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Invalid refresh token.');

  return { session: rotated, refreshToken: tokens.buildRefreshToken(rotated.id, newSecret) };
}

async function updateSessionRole(sessionId, role) {
  await Session.updateOne({ _id: sessionId }, { $set: { role } });
}

async function revokeSession(sessionId) {
  await Session.deleteOne({ _id: sessionId });
  events.emit('session.revoked', { sessionId: String(sessionId) });
}

// Used for logout-all now; password change, role change and risk flags later.
async function revokeAllSessionsForUser(userId) {
  const result = await Session.deleteMany({ userId });
  events.emit('user.sessions.revoked', { userId: String(userId) });
  return result.deletedCount;
}

module.exports = {
  createSession,
  getActiveSession,
  touchSession,
  rotateRefreshToken,
  updateSessionRole,
  revokeSession,
  revokeAllSessionsForUser,
};
