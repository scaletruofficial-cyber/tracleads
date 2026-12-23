const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const env = require('../config/env');

const ISSUER = 'tracleads';
const OBJECT_ID_PATTERN = /^[a-f0-9]{24}$/i;

function signAccessToken({ userId, sessionId }) {
  return jwt.sign({ sid: String(sessionId) }, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    issuer: ISSUER,
    subject: String(userId),
    expiresIn: env.ACCESS_TOKEN_TTL,
  });
}

// Throws a jsonwebtoken error if the token is invalid or expired.
function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'], issuer: ISSUER });
}

// Refresh tokens are opaque: "<sessionId>.<random secret>". Only a SHA-256 hash of the secret is stored.
function generateRefreshSecret() {
  return crypto.randomBytes(48).toString('base64url');
}

function buildRefreshToken(sessionId, secret) {
  return `${sessionId}.${secret}`;
}

function parseRefreshToken(token) {
  if (typeof token !== 'string') return null;
  const separator = token.indexOf('.');
  if (separator <= 0) return null;

  const sessionId = token.slice(0, separator);
  const secret = token.slice(separator + 1);
  if (!OBJECT_ID_PATTERN.test(sessionId) || !secret) return null;

  return { sessionId, secret };
}

function hashToken(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

module.exports = {
  signAccessToken,
  verifyAccessToken,
  generateRefreshSecret,
  buildRefreshToken,
  parseRefreshToken,
  hashToken,
  safeEqual,
  OBJECT_ID_PATTERN,
};
