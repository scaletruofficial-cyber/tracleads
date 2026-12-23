const AppError = require('../utils/AppError');
const realtime = require('../realtime');
const { parseRange } = require('../utils/dateRange');
const { notFound } = require('./crudFactory');
const { assertRecordExists } = require('../services/recordLookup');
const { activityRepo } = require('../repositories');
const { ROLES } = require('../constants/roles');
const { RELATED_KINDS } = require('../constants/crm');

const MANAGER_ROLES = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.MANAGER];
const OBJECT_ID = /^[a-f0-9]{24}$/i;

// Timeline entries, newest first. Filter by linked record (?relatedKind=deal&relatedId=...), ?type=, ?actorId= (or "me"),
// and ?from= / ?to= on the time the activity happened. Workspace-wide when no record is given.
async function list(req, res) {
  const { relatedKind, relatedId, type, actorId, from, to } = req.query;
  const filter = {};

  if (relatedKind !== undefined || relatedId !== undefined) {
    if (!RELATED_KINDS.includes(relatedKind) || !OBJECT_ID.test(String(relatedId))) {
      throw new AppError(400, 'VALIDATION_ERROR', '"relatedKind" and a valid "relatedId" must be given together.');
    }
    filter['relatedTo.kind'] = relatedKind;
    filter['relatedTo.id'] = relatedId;
  }
  if (typeof type === 'string' && type) filter.type = type;
  if (typeof actorId === 'string' && actorId) filter.actorId = actorId === 'me' ? req.auth.userId : actorId;
  if (from || to) {
    const range = parseRange({ from: from || new Date(0).toISOString(), to }, { maxDays: 36500 });
    filter.occurredAt = { $gte: range.from, $lte: range.to };
  }

  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 100);
  const [data, total] = await Promise.all([
    activityRepo.find(req.workspaceId, filter).sort({ occurredAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
    activityRepo.count(req.workspaceId, filter),
  ]);
  res.json({ data, meta: { page, limit, total } });
}

async function create(req, res) {
  await assertRecordExists(req.workspaceId, req.body.relatedTo);
  const activity = await activityRepo.create(req.workspaceId, { ...req.body, actorId: req.auth.userId });
  realtime.emit(req.workspaceId, 'activity.created', activity);
  res.status(201).json({ data: activity });
}

// Manual entries can be edited or deleted by their author or a manager. System entries are immutable.
async function loadEditable(req) {
  const activity = await activityRepo.findById(req.workspaceId, req.params.id);
  if (!activity) throw notFound('activity');
  if (activity.type === 'system') throw new AppError(403, 'FORBIDDEN', 'System activity cannot be changed.');
  const isAuthor = String(activity.actorId) === req.auth.userId;
  if (!isAuthor && !MANAGER_ROLES.includes(req.auth.role)) throw new AppError(403, 'FORBIDDEN', 'Only the author or a manager can change this activity.');
  return activity;
}

async function update(req, res) {
  await loadEditable(req);
  const activity = await activityRepo.updateById(req.workspaceId, req.params.id, req.body);
  if (!activity) throw notFound('activity');
  realtime.emit(req.workspaceId, 'activity.updated', activity);
  res.json({ data: activity });
}

async function remove(req, res) {
  await loadEditable(req);
  const activity = await activityRepo.deleteById(req.workspaceId, req.params.id);
  if (!activity) throw notFound('activity');
  realtime.emit(req.workspaceId, 'activity.deleted', { id: activity.id });
  res.status(204).end();
}

module.exports = { list, create, update, remove };
