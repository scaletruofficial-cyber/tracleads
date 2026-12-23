const AppError = require('../utils/AppError');
const User = require('../models/User');
const Workspace = require('../models/Workspace');
const { ROLES } = require('../constants/roles');
const { userRepo, inviteRepo } = require('../repositories');
const oneTimeTokens = require('./oneTimeTokenService');
const emailService = require('./emailService');
const sessionService = require('./sessionService');

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const publicMember = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, status: u.status, emailVerified: u.emailVerified, lastLoginAt: u.lastLoginAt, createdAt: u.createdAt });

const listMembers = async (workspaceId) => (await userRepo.find(workspaceId).sort({ createdAt: 1 })).map(publicMember);

const listInvites = (workspaceId) => inviteRepo.find(workspaceId, { type: 'invite' }).sort({ createdAt: -1 }).select('email role expiresAt createdAt');

async function invite({ workspaceId, inviter, email, role }) {
  if (await User.exists({ email })) throw new AppError(409, 'EMAIL_IN_USE', 'A user with this email already exists.');

  const workspace = await Workspace.findById(workspaceId).select('name');
  const token = await oneTimeTokens.issue({ type: 'invite', ttlMs: INVITE_TTL_MS, workspaceId, email, role, invitedBy: inviter.userId });
  const emailSent = await emailService.sendInvite({ to: email, workspaceName: workspace.name, inviterName: inviter.name, token });
  return { email, role, emailSent, inviteLink: emailService.link('/accept-invite', token) };
}

// Tokens are stored hashed, so a link can't be read back. This issues a fresh one
// (the earlier link stops working) for an invitation that is still pending.
async function regenerateInviteLink({ workspaceId, inviter, inviteId }) {
  const existing = await inviteRepo.model.findOne({ _id: inviteId, workspaceId, type: 'invite' });
  if (!existing) throw new AppError(404, 'NOT_FOUND', 'Invitation not found.');
  const token = await oneTimeTokens.issue({ type: 'invite', ttlMs: INVITE_TTL_MS, workspaceId, email: existing.email, role: existing.role, invitedBy: inviter.userId });
  return { email: existing.email, role: existing.role, inviteLink: emailService.link('/accept-invite', token), expiresAt: new Date(Date.now() + INVITE_TTL_MS) };
}

async function cancelInvite(workspaceId, inviteId) {
  const removed = await inviteRepo.model.findOneAndDelete({ _id: inviteId, workspaceId, type: 'invite' });
  if (!removed) throw new AppError(404, 'NOT_FOUND', 'Invitation not found.');
}

async function updateMember({ workspaceId, actorId, memberId, role, status }) {
  const member = await userRepo.findById(workspaceId, memberId);
  if (!member) throw new AppError(404, 'NOT_FOUND', 'Team member not found.');
  if (String(member._id) === actorId) throw new AppError(400, 'CANNOT_MODIFY_SELF', 'You cannot change your own role or status.');

  const workspace = await Workspace.findById(workspaceId).select('ownerId');
  if (String(workspace.ownerId) === String(member._id) || member.role === ROLES.SUPER_ADMIN) {
    throw new AppError(403, 'PROTECTED_USER', 'This account cannot be modified.');
  }

  const roleChanged = role && role !== member.role;
  const statusChanged = status && status !== member.status;
  if (!roleChanged && !statusChanged) return { member: publicMember(member), changes: {} };

  if (roleChanged) member.role = role;
  if (statusChanged) member.status = status;
  await member.save();

  // Instant effect: the member's existing sessions (and sockets) are revoked.
  await sessionService.revokeAllSessionsForUser(member._id);
  return { member: publicMember(member), changes: { ...(roleChanged && { role }), ...(statusChanged && { status }) } };
}

module.exports = { listMembers, listInvites, invite, regenerateInviteLink, cancelInvite, updateMember };
