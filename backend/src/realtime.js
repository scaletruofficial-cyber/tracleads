const { Server } = require('socket.io');
const env = require('./config/env');
const logger = require('./utils/logger');
const events = require('./utils/events');
const tokenService = require('./services/tokenService');
const sessionService = require('./services/sessionService');

let io = null;

const rooms = {
  workspace: (id) => `ws:${id}`,
  user: (id) => `user:${id}`,
  session: (id) => `session:${id}`,
};

/**
 * Single-instance Socket.IO. Every socket must present a valid access token whose session is still
 * active, and is placed in exactly one workspace room, so events can never cross tenants.
 */
function init(httpServer) {
  io = new Server(httpServer, { cors: { origin: env.corsOrigins } });

  io.use(async (socket, next) => {
    try {
      const payload = tokenService.verifyAccessToken(socket.handshake.auth?.token);
      const session = await sessionService.getActiveSession(payload.sid);
      if (!session || String(session.userId) !== payload.sub) throw new Error('inactive session');

      socket.data = { userId: payload.sub, sessionId: payload.sid, workspaceId: String(session.workspaceId) };
      next();
    } catch {
      next(new Error('UNAUTHENTICATED'));
    }
  });

  io.on('connection', (socket) => {
    const { workspaceId, userId, sessionId } = socket.data;
    socket.join([rooms.workspace(workspaceId), rooms.user(userId), rooms.session(sessionId)]);
  });

  // A revoked session must not keep receiving events.
  events.on('session.revoked', ({ sessionId }) => io.in(rooms.session(sessionId)).disconnectSockets(true));
  events.on('user.sessions.revoked', ({ userId }) => io.in(rooms.user(userId)).disconnectSockets(true));

  logger.info('Socket.IO ready');
  return io;
}

// Broadcasts to everyone connected to a workspace. A no-op when sockets are not initialised.
function emit(workspaceId, event, payload) {
  if (!io) return;
  io.to(rooms.workspace(workspaceId)).emit(event, payload?.toJSON ? payload.toJSON() : payload);
}

// Sends to every device a single user has connected (notifications are personal, never workspace-wide).
function emitToUser(userId, event, payload) {
  if (!io) return;
  io.to(rooms.user(userId)).emit(event, payload?.toJSON ? payload.toJSON() : payload);
}

function close() {
  return io ? io.close() : undefined;
}

module.exports = { init, emit, emitToUser, close };
