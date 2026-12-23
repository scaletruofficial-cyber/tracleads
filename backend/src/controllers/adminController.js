const { z } = require('zod');
const AppError = require('../utils/AppError');
const SecurityEvent = require('../models/SecurityEvent');
const Workspace = require('../models/Workspace');
const User = require('../models/User');
const workspaceService = require('../services/workspaceService');
const sessionService = require('../services/sessionService');

const DAY_MS = 24 * 60 * 60 * 1000;
const paging = (q) => {
  const page = Math.max(parseInt(q.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(q.limit, 10) || 50, 1), 200);
  return { page, limit, skip: (page - 1) * limit };
};

// Feed of security events, newest first. Filter with ?type= and ?severity=.
async function securityEvents(req, res) {
  const { page, limit, skip } = paging(req.query);
  const filter = {};
  if (typeof req.query.type === 'string') filter.type = req.query.type;
  if (typeof req.query.severity === 'string') filter.severity = req.query.severity;

  const [data, total] = await Promise.all([
    SecurityEvent.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    SecurityEvent.countDocuments(filter),
  ]);
  res.json({ data, meta: { page, limit, total } });
}

// Last 24 hours: counts by type and severity, plus the noisiest IPs for hostile event types.
async function securitySummary(req, res) {
  const since = new Date(Date.now() - DAY_MS);
  const recent = { $match: { createdAt: { $gte: since } } };
  const hostile = ['login_failed', 'account_locked', 'ingest_invalid_signature', 'webhook_invalid_signature', 'refresh_token_reused'];

  const [byType, bySeverity, topIps] = await Promise.all([
    SecurityEvent.aggregate([recent, { $group: { _id: '$type', count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    SecurityEvent.aggregate([recent, { $group: { _id: '$severity', count: { $sum: 1 } } }]),
    SecurityEvent.aggregate([
      { $match: { createdAt: { $gte: since }, type: { $in: hostile }, ip: { $exists: true } } },
      { $group: { _id: '$ip', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 5 },
    ]),
  ]);

  res.json({
    data: {
      since,
      byType: Object.fromEntries(byType.map((r) => [r._id, r.count])),
      bySeverity: Object.fromEntries(bySeverity.map((r) => [r._id, r.count])),
      topIps: topIps.map((r) => ({ ip: r._id, count: r.count })),
    },
  });
}

async function listWorkspaces(req, res) {
  const { page, limit, skip } = paging(req.query);
  const [data, total] = await Promise.all([
    Workspace.find().sort({ createdAt: -1 }).skip(skip).limit(limit).select('name status subscriptionStatus trialEndsAt createdAt'),
    Workspace.countDocuments(),
  ]);
  res.json({ data, meta: { page, limit, total } });
}

const updateWorkspaceSchema = z.object({
  status: z.enum(['active', 'suspended']).optional(),
  subscriptionStatus: z.enum(['trialing', 'active', 'past_due', 'canceled', 'expired']).optional(),
  trialEndsAt: z.string().refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid date').transform((s) => new Date(s)).optional(),
});

// Manual subscription control until billing is integrated.
async function updateWorkspace(req, res) {
  const parsed = updateWorkspaceSchema.safeParse(req.body ?? {});
  if (!parsed.success) throw new AppError(400, 'VALIDATION_ERROR', 'Invalid request data.', parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })));

  const workspace = await Workspace.findByIdAndUpdate(req.params.id, { $set: parsed.data }, { new: true });
  if (!workspace) throw new AppError(404, 'NOT_FOUND', 'Workspace not found.');

  workspaceService.invalidate(workspace._id);
  if (parsed.data.status === 'suspended') {
    const users = await User.find({ workspaceId: workspace._id }).select('_id');
    await Promise.all(users.map((u) => sessionService.revokeAllSessionsForUser(u._id)));
  }
  res.json({ data: workspace });
}

module.exports = { securityEvents, securitySummary, listWorkspaces, updateWorkspace };
