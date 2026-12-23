const bcrypt = require('bcryptjs');
const mongoose = require('../config/mongoose');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const User = require('../models/User');
const Workspace = require('../models/Workspace');
const { userRepo } = require('../repositories');
const { ROLES } = require('../constants/roles');
const sessionService = require('./sessionService');
const tokenService = require('./tokenService');
const oneTimeTokens = require('./oneTimeTokenService');
const securityService = require('./securityService');
const loginRisk = require('./loginRiskService');
const emailService = require('./emailService');
const { notify } = require('./notificationService');

const BCRYPT_ROUNDS = env.NODE_ENV === 'test' ? 4 : 12;
const MAX_LOCK_MINUTES = 60;
const HOUR_MS = 60 * 60 * 1000;

// Compared against when an email is unknown, so response time does not reveal whether an account exists.
const DUMMY_HASH = bcrypt.hashSync('tracleads-timing-equaliser', BCRYPT_ROUNDS);

const invalidCredentials = () => new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
const invalidToken = () => new AppError(400, 'INVALID_TOKEN', 'This link is invalid or has expired.');

function toPublicUser(user) {
  return {
    id: user.id,
    workspaceId: String(user.workspaceId),
    name: user.name,
    email: user.email,
    role: user.role,
    emailVerified: user.emailVerified,
  };
}

function toPublicWorkspace(workspace) {
  return {
    id: workspace.id,
    name: workspace.name,
    subscriptionStatus: workspace.subscriptionStatus,
    trialEndsAt: workspace.trialEndsAt,
  };
}

function buildAuthResult({ user, workspace, session, refreshToken }) {
  return {
    user: toPublicUser(user),
    workspace: toPublicWorkspace(workspace),
    accessToken: tokenService.signAccessToken({ userId: user._id, sessionId: session.id }),
    refreshToken,
  };
}

async function sendVerification(user) {
  const token = await oneTimeTokens.issue({ type: 'verify_email', userId: user._id, workspaceId: user.workspaceId, ttlMs: 24 * HOUR_MS });
  const emailSent = await emailService.sendVerifyEmail({ to: user.email, name: user.name, token });
  return { emailSent, token };
}

/**
 * Creates a workspace and its first user (the business owner, role "admin").
 * Transactions are avoided on purpose (they need a replica set), so a failed user
 * insert rolls the workspace back manually.
 */
async function register({ workspaceName, name, email, password, ip, userAgent }) {
  if (await User.exists({ email })) {
    throw new AppError(409, 'EMAIL_IN_USE', 'An account with this email already exists.');
  }

  const userId = new mongoose.Types.ObjectId();
  const trialEndsAt = new Date(Date.now() + env.TRIAL_DAYS * 24 * HOUR_MS);
  const workspace = await Workspace.create({ name: workspaceName, ownerId: userId, trialEndsAt });

  let user;
  try {
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    user = await User.create({ _id: userId, workspaceId: workspace._id, name, email, passwordHash, role: ROLES.ADMIN });
  } catch (err) {
    await Workspace.deleteOne({ _id: workspace._id });
    throw err;
  }

  await loginRisk.remember(user, { ip, userAgent });
  void sendVerification(user);

  const { session, refreshToken } = await sessionService.createSession({ user, ip, userAgent });
  return buildAuthResult({ user, workspace, session, refreshToken });
}

// Progressive backoff: after LOGIN_LOCK_THRESHOLD failures the account locks for
// 1, 2, 4, 8 ... minutes (capped at 60). A successful login resets the counter.
async function recordFailedLogin(user, ctx) {
  const updated = await User.findByIdAndUpdate(user._id, { $inc: { failedLoginCount: 1 } }, { new: true });
  const base = { ...ctx, userId: user._id, workspaceId: user.workspaceId };

  if (updated.failedLoginCount >= env.LOGIN_LOCK_THRESHOLD) {
    const minutes = Math.min(2 ** (updated.failedLoginCount - env.LOGIN_LOCK_THRESHOLD), MAX_LOCK_MINUTES);
    await User.updateOne({ _id: user._id }, { $set: { lockUntil: new Date(Date.now() + minutes * 60 * 1000) } });
    await securityService.log('account_locked', { ...base, severity: 'critical', metadata: { failedAttempts: updated.failedLoginCount, minutes } });
  } else {
    await securityService.log('login_failed', { ...base, metadata: { reason: 'wrong_password' } });
  }
}

async function login({ email, password, ip, userAgent }) {
  const ctx = { ip, userAgent };

  // Login is the one place a user is looked up without a workspace: the email identifies the tenant.
  const user = await User.findOne({ email }).select('+passwordHash');

  if (!user) {
    await bcrypt.compare(password, DUMMY_HASH);
    await securityService.log('login_failed', { ...ctx, metadata: { reason: 'unknown_email' } });
    throw invalidCredentials();
  }

  if (user.lockUntil && user.lockUntil > new Date()) {
    throw new AppError(429, 'ACCOUNT_LOCKED', 'Too many failed attempts. Please try again later.');
  }

  if (!(await bcrypt.compare(password, user.passwordHash))) {
    await recordFailedLogin(user, ctx);
    throw invalidCredentials();
  }

  if (user.status !== 'active') {
    throw new AppError(403, 'ACCOUNT_DISABLED', 'This account has been disabled.');
  }

  const workspace = await Workspace.findById(user.workspaceId);
  if (!workspace || workspace.status !== 'active') {
    throw new AppError(403, 'WORKSPACE_INACTIVE', 'This workspace is not active.');
  }

  await loginRisk.check(user, ctx);
  await User.updateOne({ _id: user._id }, { $set: { failedLoginCount: 0, lastLoginAt: new Date() }, $unset: { lockUntil: 1 } });

  const { session, refreshToken } = await sessionService.createSession({ user, ip, userAgent });
  return buildAuthResult({ user, workspace, session, refreshToken });
}

async function refresh({ refreshToken: presentedToken, ip, userAgent }) {
  let rotated;
  try {
    rotated = await sessionService.rotateRefreshToken(presentedToken);
  } catch (err) {
    if (err.code === 'REFRESH_TOKEN_REUSED') {
      await securityService.log('refresh_token_reused', { ip, userAgent, severity: 'critical' });
    }
    throw err;
  }
  const { session, refreshToken } = rotated;

  const user = await User.findById(session.userId);
  if (!user || user.status !== 'active') {
    await sessionService.revokeSession(session._id);
    throw new AppError(401, 'SESSION_REVOKED', 'Your session is no longer active. Please sign in again.');
  }

  const workspace = await Workspace.findById(user.workspaceId);
  if (!workspace || workspace.status !== 'active') {
    await sessionService.revokeSession(session._id);
    throw new AppError(403, 'WORKSPACE_INACTIVE', 'This workspace is not active.');
  }

  if (session.role !== user.role) await sessionService.updateSessionRole(session._id, user.role);

  return buildAuthResult({ user, workspace, session, refreshToken });
}

const logout = (sessionId) => sessionService.revokeSession(sessionId);
const logoutAll = (userId) => sessionService.revokeAllSessionsForUser(userId);

async function getCurrentUser({ workspaceId, userId }) {
  const user = await userRepo.findById(workspaceId, userId);
  const workspace = await Workspace.findById(workspaceId);
  if (!user || !workspace) throw new AppError(404, 'NOT_FOUND', 'Account not found.');
  return { user: toPublicUser(user), workspace: toPublicWorkspace(workspace) };
}

async function verifyEmail(rawToken) {
  const token = await oneTimeTokens.consume('verify_email', rawToken);
  if (!token) throw invalidToken();
  await User.updateOne({ _id: token.userId }, { $set: { emailVerified: true } });
}

async function resendVerification({ workspaceId, userId }) {
  const user = await userRepo.findById(workspaceId, userId);
  if (!user || user.emailVerified) return { emailSent: false, verificationLink: null };
  const { emailSent, token } = await sendVerification(user);
  // Only handed back while no email provider is configured; otherwise the link goes by email alone.
  const verificationLink = emailService.manualLinksEnabled() ? emailService.link('/verify-email', token) : null;
  return { emailSent, verificationLink };
}

// Always succeeds from the caller's point of view, so it cannot be used to discover accounts.
async function forgotPassword(email) {
  const user = await User.findOne({ email, status: 'active' });
  if (!user) return;
  const token = await oneTimeTokens.issue({ type: 'reset_password', userId: user._id, workspaceId: user.workspaceId, ttlMs: HOUR_MS });
  await emailService.sendPasswordReset({ to: user.email, name: user.name, token });
}

async function setPassword(userId, password) {
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  await User.updateOne({ _id: userId }, { $set: { passwordHash, failedLoginCount: 0 }, $unset: { lockUntil: 1 } });
  await sessionService.revokeAllSessionsForUser(userId); // every device must sign in again
}

async function resetPassword({ token: rawToken, password, ip, userAgent }) {
  const token = await oneTimeTokens.consume('reset_password', rawToken);
  if (!token) throw invalidToken();
  await setPassword(token.userId, password);
  await securityService.log('password_reset', { ip, userAgent, userId: token.userId, workspaceId: token.workspaceId, severity: 'info' });
}

async function changePassword({ userId, currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new AppError(400, 'INVALID_PASSWORD', 'Current password is incorrect.');
  }
  await setPassword(userId, newPassword);
}

// Completes a team invitation: creates the user inside the inviting workspace and signs them in.
async function acceptInvite({ token: rawToken, name, password, ip, userAgent }) {
  const invite = await oneTimeTokens.consume('invite', rawToken);
  if (!invite) throw invalidToken();

  const workspace = await Workspace.findById(invite.workspaceId);
  if (!workspace || workspace.status !== 'active') throw new AppError(403, 'WORKSPACE_INACTIVE', 'This workspace is not active.');

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const user = await User.create({
    workspaceId: workspace._id,
    name,
    email: invite.email,
    passwordHash,
    role: invite.role,
    emailVerified: true, // they received the invitation at this address
  });

  await loginRisk.remember(user, { ip, userAgent });
  const { session, refreshToken } = await sessionService.createSession({ user, ip, userAgent });

  if (invite.invitedBy) {
    await notify(workspace._id, {
      recipients: [invite.invitedBy], category: 'team', type: 'invite.accepted', actorId: user._id,
      message: `${user.name} accepted your invitation and joined the team.`,
    });
  }
  return buildAuthResult({ user, workspace, session, refreshToken });
}

module.exports = {
  register, login, refresh, logout, logoutAll, getCurrentUser,
  verifyEmail, resendVerification, forgotPassword, resetPassword, changePassword, acceptInvite,
};
