const crypto = require('crypto');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const Workspace = require('../models/Workspace');
const { encrypt } = require('../utils/crypto');
const auditService = require('../services/auditService');
const { createCrud, notFound } = require('./crudFactory');
const { auditRepo, integrationRepo } = require('../repositories');

const view = (ws) => ({
  id: ws.id,
  name: ws.name,
  subscriptionStatus: ws.subscriptionStatus,
  trialEndsAt: ws.trialEndsAt,
  ingest: { enabled: Boolean(ws.ingest?.apiKey), apiKey: ws.ingest?.apiKey, allowedOrigins: ws.ingest?.allowedOrigins || [] },
});

async function get(req, res) {
  res.json({ data: view(await Workspace.findById(req.workspaceId)) });
}

async function update(req, res) {
  const set = {};
  if (req.body.name) set.name = req.body.name;
  if (req.body.allowedOrigins) set['ingest.allowedOrigins'] = req.body.allowedOrigins;

  const ws = await Workspace.findByIdAndUpdate(req.workspaceId, { $set: set }, { new: true });
  await auditService.record(req, 'settings.updated', { metadata: Object.keys(set) });
  res.json({ data: view(ws) });
}

// Creates or rotates the ingest credentials. The secret is returned exactly once.
async function regenerateIngest(req, res) {
  const apiKey = `tlk_${crypto.randomBytes(16).toString('hex')}`;
  const secret = `tls_${crypto.randomBytes(32).toString('hex')}`;
  await Workspace.updateOne({ _id: req.workspaceId }, { $set: { 'ingest.apiKey': apiKey, 'ingest.secretEnc': encrypt(secret) } });
  await auditService.record(req, 'ingest.regenerated');
  res.json({ data: { apiKey, secret } });
}

async function revokeIngest(req, res) {
  await Workspace.updateOne({ _id: req.workspaceId }, { $unset: { 'ingest.apiKey': 1, 'ingest.secretEnc': 1 } });
  await auditService.record(req, 'ingest.revoked');
  res.status(204).end();
}

// ---- platform integrations
const integrationView = (i) => ({
  id: i.id,
  platform: i.platform,
  label: i.label,
  status: i.status,
  lastEventAt: i.lastEventAt,
  webhookUrl: `${env.API_URL}/api/webhooks/${i.platform}/${i.id}`,
});

async function listIntegrations(req, res) {
  res.json({ data: (await integrationRepo.find(req.workspaceId).sort({ createdAt: -1 })).map(integrationView) });
}

async function createIntegration(req, res) {
  const { platform, label, secret } = req.body;
  const integration = await integrationRepo.create(req.workspaceId, { platform, label, secretEnc: encrypt(secret) });
  await auditService.record(req, 'integration.created', { targetType: 'integration', targetId: integration.id, metadata: { platform } });
  res.status(201).json({ data: integrationView(integration) });
}

async function deleteIntegration(req, res) {
  const removed = await integrationRepo.deleteById(req.workspaceId, req.params.id);
  if (!removed) throw notFound('integration');
  await auditService.record(req, 'integration.deleted', { targetType: 'integration', targetId: removed.id });
  res.status(204).end();
}

const auditLogs = createCrud({ name: 'audit', repo: auditRepo, filterFields: ['userId', 'action', 'targetType'] });

module.exports = { get, update, regenerateIngest, revokeIngest, listIntegrations, createIntegration, deleteIntegration, listAuditLogs: auditLogs.list };
