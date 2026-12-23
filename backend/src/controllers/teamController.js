const teamService = require('../services/teamService');
const auditService = require('../services/auditService');
const { userRepo } = require('../repositories');

module.exports = {
  async list(req, res) {
    res.json({ data: await teamService.listMembers(req.workspaceId) });
  },
  async listInvites(req, res) {
    res.json({ data: await teamService.listInvites(req.workspaceId) });
  },
  async invite(req, res) {
    const inviter = await userRepo.findById(req.workspaceId, req.auth.userId);
    const data = await teamService.invite({ workspaceId: req.workspaceId, inviter: { userId: req.auth.userId, name: inviter.name }, ...req.body });
    await auditService.record(req, 'team.invited', { targetType: 'invite', metadata: { email: data.email, role: data.role } });
    res.status(201).json({ data });
  },
  async inviteLink(req, res) {
    const data = await teamService.regenerateInviteLink({ workspaceId: req.workspaceId, inviter: { userId: req.auth.userId }, inviteId: req.params.id });
    await auditService.record(req, 'team.invite_link_created', { targetType: 'invite', targetId: req.params.id });
    res.json({ data });
  },
  async cancelInvite(req, res) {
    await teamService.cancelInvite(req.workspaceId, req.params.id);
    await auditService.record(req, 'team.invite_canceled', { targetType: 'invite', targetId: req.params.id });
    res.status(204).end();
  },
  async updateMember(req, res) {
    const { member, changes } = await teamService.updateMember({ workspaceId: req.workspaceId, actorId: req.auth.userId, memberId: req.params.id, ...req.body });
    if (Object.keys(changes).length) await auditService.record(req, 'team.member_updated', { targetType: 'user', targetId: member.id, metadata: changes });
    res.json({ data: member });
  },
};
