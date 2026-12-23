const mongoose = require('../config/mongoose');
const logger = require('../utils/logger');
const { leadRepo, dealRepo, taskRepo, activityRepo } = require('../repositories');
const { ROLES } = require('../constants/roles');
const { DEAL_STAGES, OPEN_DEAL_STAGES, OPEN_LEAD_STATUSES, OPEN_TASK_STATUSES } = require('../constants/crm');

const DAY_MS = 24 * 60 * 60 * 1000;
const clamp = (n, min, max, fallback) => (Number.isFinite(n) ? Math.min(Math.max(n, min), max) : fallback);

// Count and summed value per key. Two single-accumulator aggregations (instead of one with two) keeps the result
// correct on every MongoDB-compatible server. Values are grouped by currency and never converted.
async function countAndValue(repo, ws, match, keyFields) {
  const _id = Object.fromEntries(keyFields.map((f) => [f, `$${f}`]));
  const [counts, values] = await Promise.all([
    repo.aggregate(ws, [{ $match: match }, { $group: { _id, n: { $sum: 1 } } }]),
    repo.aggregate(ws, [{ $match: match }, { $group: { _id, v: { $sum: '$value' } } }]),
  ]);
  const key = (row) => keyFields.map((f) => row._id[f]).join('|');
  const rows = new Map(counts.map((r) => [key(r), { ...r._id, count: r.n, value: 0 }]));
  for (const r of values) if (rows.has(key(r))) rows.get(key(r)).value = r.v;
  return [...rows.values()];
}

const sumByCurrency = (rows) => rows.reduce((t, r) => ({ ...t, [r.currency]: (t[r.currency] ?? 0) + r.value }), {});

/**
 * One call for the whole dashboard. Each section is computed independently: a failing section comes back as null and is
 * named in meta.errors, so the page can show the rest. Figures are computed live from the database (not cached) and
 * stamped with generatedAt.
 *
 * Scope: sales agents and support staff see their own records; managers, admins and viewers see the whole workspace
 * (managers and admins may pass ?scope=mine). The scope is returned so the UI can label it.
 * Query: ?days= (won-deals window, 1-90, default 30), ?tzOffset= (minutes east of UTC, for "today").
 */
async function dashboard(req, res) {
  const ws = req.workspaceId;
  const me = req.auth.userId;
  const meId = new mongoose.Types.ObjectId(me);
  const narrowed = [ROLES.SALES_AGENT, ROLES.SUPPORT_STAFF].includes(req.auth.role) || req.query.scope === 'mine';
  const scope = narrowed ? 'mine' : 'workspace';


  const own = narrowed ? { assignedTo: meId } : {}; // aggregation matches need real ObjectIds
  const ownFind = narrowed ? { assignedTo: me } : {};

  const days = clamp(parseInt(req.query.days, 10), 1, 90, 30);
  const now = new Date();
  const from = new Date(now.getTime() - days * DAY_MS);
  const tz = clamp(parseInt(req.query.tzOffset, 10), -840, 840, 0) * 60000;
  const localMidnightUtc = Math.floor((now.getTime() + tz) / DAY_MS) * DAY_MS; // the user's calendar date, as 00:00 UTC
  const startOfToday = new Date(localMidnightUtc - tz);
  const endOfToday = new Date(startOfToday.getTime() + DAY_MS);
  const dateOnlyToday = { $gte: new Date(localMidnightUtc), $lt: new Date(localMidnightUtc + DAY_MS) };
  const openTask = { ...ownFind, status: { $in: OPEN_TASK_STATUSES } };
  // Tasks without a time of day are stored as 00:00 UTC of their date, so they are matched by calendar date.
  const dueTodayFilter = { ...openTask, $or: [{ hasDueTime: true, dueAt: { $gte: startOfToday, $lt: endOfToday } }, { hasDueTime: { $ne: true }, dueAt: dateOnlyToday }] };
  const overdueFilter = { ...openTask, $or: [{ hasDueTime: true, dueAt: { $lt: now } }, { hasDueTime: { $ne: true }, dueAt: { $lt: new Date(localMidnightUtc) } }] };

  const sections = {
    async kpis() {
      const [openLeads, activeDeals, won, dueToday, overdue] = await Promise.all([
        leadRepo.count(ws, { ...ownFind, status: { $in: OPEN_LEAD_STATUSES } }),
        countAndValue(dealRepo, ws, { ...own, stage: { $in: OPEN_DEAL_STAGES } }, ['currency']),
        countAndValue(dealRepo, ws, { ...own, stage: 'won', closedAt: { $gte: from, $lte: now } }, ['currency']),
        taskRepo.count(ws, dueTodayFilter),
        taskRepo.count(ws, overdueFilter),
      ]);
      return {
        openLeads,
        activeDeals: { count: activeDeals.reduce((n, r) => n + r.count, 0), value: sumByCurrency(activeDeals) },
        tasksDueToday: dueToday,
        tasksOverdue: overdue,
        dealsWon: { count: won.reduce((n, r) => n + r.count, 0), value: sumByCurrency(won), from, to: now, days },
      };
    },

    async pipeline() {
      const rows = await countAndValue(dealRepo, ws, own, ['stage', 'currency']);
      return DEAL_STAGES.map((stage) => {
        const inStage = rows.filter((r) => r.stage === stage);
        return { stage, count: inStage.reduce((n, r) => n + r.count, 0), value: sumByCurrency(inStage) };
      });
    },

    // Open tasks that need attention: overdue first, then soonest due.
    async tasks() {
      const items = await taskRepo
        .find(ws, { ...ownFind, status: { $in: OPEN_TASK_STATUSES }, dueAt: { $ne: null } })
        .sort({ dueAt: 1 })
        .limit(8);
      return items;
    },

    async activity() {
      return activityRepo.find(ws, narrowed ? { actorId: me } : {}).sort({ occurredAt: -1, _id: -1 }).limit(10);
    },
  };

  const names = Object.keys(sections);
  const settled = await Promise.allSettled(names.map((n) => sections[n]()));
  const data = { scope, generatedAt: now, period: { from, to: now, days }, today: { from: startOfToday, to: endOfToday } };
  const errors = [];
  settled.forEach((result, i) => {
    if (result.status === 'fulfilled') data[names[i]] = result.value;
    else {
      data[names[i]] = null;
      errors.push(names[i]);
      logger.error('Dashboard section failed', { section: names[i], error: result.reason?.message });
    }
  });

  res.json({ data, meta: { errors } });
}

module.exports = { dashboard };