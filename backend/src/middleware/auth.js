const AppError = require('../utils/AppError');
const tokens = require('../services/tokenService');
const sessionService = require('../services/sessionService');

/**
 * Authenticates a request and establishes the tenant context.
 * Sets:
 *   req.auth        { userId, workspaceId, role, sessionId }
 *   req.workspaceId the tenant every repository call must use
 */
async function auth(req, res, next) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(new AppError(401, 'UNAUTHENTICATED', 'Authentication required.'));
  }

  let payload;
  try {
    payload = tokens.verifyAccessToken(token);
  } catch (err) {
    const code = err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN';
    return next(new AppError(401, code, 'Invalid or expired access token.'));
  }

  // Instant revocation: a valid JWT is useless once its session is gone.
  const session = await sessionService.getActiveSession(payload.sid);
  if (!session || String(session.userId) !== payload.sub) {
    return next(new AppError(401, 'SESSION_REVOKED', 'Your session is no longer active. Please sign in again.'));
  }

  await sessionService.touchSession(session);

  req.auth = {
    userId: String(session.userId),
    workspaceId: String(session.workspaceId),
    role: session.role,
    sessionId: session.id,
  };
  req.workspaceId = req.auth.workspaceId;

  next();
}

module.exports = auth;
