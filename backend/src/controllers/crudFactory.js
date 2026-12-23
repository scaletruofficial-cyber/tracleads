const AppError = require('../utils/AppError');
const realtime = require('../realtime');
const logger = require('../utils/logger');
const auditService = require('../services/auditService');

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Enumerated fields that accept a comma-separated list of values.
const LIST_FIELDS = new Set(['status', 'type', 'priority', 'stage']);
const notFound = (name) => new AppError(404, 'NOT_FOUND', `${name} not found.`);

/**
 * Generic tenant-scoped CRUD handlers.
 *   searchFields  fields matched by ?q=
 *   filterFields  fields filterable by equality (?status=..., ?assignedTo=me)
 *   sortFields    extra sortable fields (createdAt / updatedAt always allowed)
 *   refs          { field: repository } - referenced ids must exist in the SAME workspace
 *   defaults      { field: (req) => value } applied on create when the field is absent
 *   transform     (body, existing, req) => void, for derived fields (e.g. closedAt)
 *   verify        async (body, req) => void for checks that span fields (e.g. a task's linked record)
 *   uniqueEmail   when true, a second record with the same email in the workspace is refused (409 DUPLICATE_EMAIL)
 *   stamp         when true, records createdBy / updatedBy from the signed-in user
 *   hooks         { created(doc, req), updated(doc, before, req) } run after a successful write (timeline entries,
 *                 notifications). A failing hook is logged and never fails the request.
 */
function createCrud({ name, repo, searchFields = [], filterFields = [], sortFields = [], refs = {}, defaults = {}, transform, verify, stamp = false, hooks = {}, uniqueEmail = false }) {
  const allowedSort = new Set(['createdAt', 'updatedAt', ...sortFields]);
  const event = (suffix) => `${name}.${suffix}`;

  async function runHook(fn, ...args) {
    try {
      await fn?.(...args);
    } catch (err) {
      logger.error(`${name} hook failed`, { error: err.message });
    }
  }

  async function checkRefs(workspaceId, body) {
    for (const [field, refRepo] of Object.entries(refs)) {
      if (body[field] && !(await refRepo.count(workspaceId, { _id: body[field] }))) {
        throw new AppError(400, 'INVALID_REFERENCE', `"${field}" does not exist in this workspace.`);
      }
    }
  }

  async function checkDuplicateEmail(workspaceId, body, excludeId) {
    if (!uniqueEmail || typeof body.email !== 'string' || !body.email) return;
    const filter = { email: body.email };
    if (excludeId) filter._id = { $ne: excludeId };
    const [match] = await repo.find(workspaceId, filter).limit(1);
    if (match) {
      const message = `A ${name} with this email already exists (${match.name}).`;
      throw new AppError(409, 'DUPLICATE_EMAIL', message, [{ field: 'email', message }]);
    }
  }

  async function checkAll(req, body, excludeId) {
    await checkDuplicateEmail(req.workspaceId, body, excludeId);
    await checkRefs(req.workspaceId, body);
    await verify?.(body, req);
  }

  function buildFilter(req) {
    const filter = {};
    for (const field of filterFields) {
      const value = req.query[field];
      if (typeof value !== 'string' || !value) continue;
      if (value === 'me' && field === 'assignedTo') filter[field] = req.auth.userId;
      else if (LIST_FIELDS.has(field) && value.includes(',')) filter[field] = { $in: value.split(',').slice(0, 10) }; // ?status=todo,in_progress
      else filter[field] = value;
    }
    const q = req.query.q;
    if (typeof q === 'string' && q.trim() && searchFields.length) {
      const pattern = new RegExp(escapeRegex(q.trim().slice(0, 100)), 'i');
      filter.$or = searchFields.map((field) => ({ [field]: pattern }));
    }
    return filter;
  }

  function buildSort(req) {
    const raw = typeof req.query.sort === 'string' ? req.query.sort : '-createdAt';
    const field = raw.replace(/^-/, '');
    return allowedSort.has(field) ? { [field]: raw.startsWith('-') ? -1 : 1 } : { createdAt: -1 };
  }

  return {
    async list(req, res) {
      const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
      const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), 100);
      const filter = buildFilter(req);

      const [data, total] = await Promise.all([
        repo.find(req.workspaceId, filter).sort(buildSort(req)).skip((page - 1) * limit).limit(limit),
        repo.count(req.workspaceId, filter),
      ]);
      res.json({ data, meta: { page, limit, total } });
    },

    async get(req, res) {
      const doc = await repo.findById(req.workspaceId, req.params.id);
      if (!doc) throw notFound(name);
      res.json({ data: doc });
    },

    async create(req, res) {
      const body = { ...req.body };
      for (const [field, getValue] of Object.entries(defaults)) if (body[field] === undefined) body[field] = getValue(req);
      if (stamp) body.createdBy = body.updatedBy = req.auth.userId;
      transform?.(body, undefined, req);
      await checkAll(req, body);

      const doc = await repo.create(req.workspaceId, body);
      realtime.emit(req.workspaceId, event('created'), doc);
      await runHook(hooks.created, doc, req);
      res.status(201).json({ data: doc });
    },

    async update(req, res) {
      const body = { ...req.body };
      let existing;
      if (stamp) body.updatedBy = req.auth.userId;
      if (transform || hooks.updated) {
        existing = await repo.findById(req.workspaceId, req.params.id);
        if (!existing) throw notFound(name);
        transform?.(body, existing, req);
      }
      await checkAll(req, body, req.params.id);

      const doc = await repo.updateById(req.workspaceId, req.params.id, body);
      if (!doc) throw notFound(name);
      realtime.emit(req.workspaceId, event('updated'), doc);
      if (existing) await runHook(hooks.updated, doc, existing, req);
      res.json({ data: doc });
    },

    async remove(req, res) {
      const doc = await repo.deleteById(req.workspaceId, req.params.id);
      if (!doc) throw notFound(name);
      await auditService.record(req, `${name}.deleted`, { targetType: name, targetId: doc.id });
      realtime.emit(req.workspaceId, event('deleted'), { id: doc.id });
      res.status(204).end();
    },
  };
}

module.exports = { createCrud, notFound };
