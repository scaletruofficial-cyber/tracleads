const authService = require('../services/authService');

const clientMeta = (req) => ({ ip: req.ip, userAgent: (req.get('user-agent') || '').slice(0, 300) });
const noContent = (res) => res.status(204).end();

module.exports = {
  async register(req, res) {
    res.status(201).json({ data: await authService.register({ ...req.body, ...clientMeta(req) }) });
  },
  async login(req, res) {
    res.json({ data: await authService.login({ ...req.body, ...clientMeta(req) }) });
  },
  async refresh(req, res) {
    res.json({ data: await authService.refresh({ refreshToken: req.body.refreshToken, ...clientMeta(req) }) });
  },
  async logout(req, res) {
    await authService.logout(req.auth.sessionId);
    noContent(res);
  },
  async logoutAll(req, res) {
    await authService.logoutAll(req.auth.userId);
    noContent(res);
  },
  async me(req, res) {
    res.json({ data: await authService.getCurrentUser({ workspaceId: req.workspaceId, userId: req.auth.userId }) });
  },
  async verifyEmail(req, res) {
    await authService.verifyEmail(req.body.token);
    noContent(res);
  },
  async resendVerification(req, res) {
    res.json({ data: await authService.resendVerification({ workspaceId: req.workspaceId, userId: req.auth.userId }) });
  },
  async forgotPassword(req, res) {
    await authService.forgotPassword(req.body.email);
    noContent(res);
  },
  async resetPassword(req, res) {
    await authService.resetPassword({ ...req.body, ...clientMeta(req) });
    noContent(res);
  },
  async changePassword(req, res) {
    await authService.changePassword({ userId: req.auth.userId, ...req.body });
    noContent(res);
  },
  async acceptInvite(req, res) {
    res.status(201).json({ data: await authService.acceptInvite({ ...req.body, ...clientMeta(req) }) });
  },
};
