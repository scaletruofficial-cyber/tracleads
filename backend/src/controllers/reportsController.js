const AppError = require('../utils/AppError');
const { parseRange } = require('../utils/dateRange');
const { OPEN_TASK_STATUSES } = require('../constants/crm');
const { leadRepo, contactRepo, companyRepo, dealRepo, taskRepo } = require('../repositories');

const toMap = (rows, valueKey) => Object.fromEntries(rows.map((r) => [r._id ?? 'unknown', valueKey ? { count: r.count, value: r.value } : r.count]));

// Dashboard / basic reports in one call. All figures are scoped to the caller's workspace.
async function summary(req, res) {
  const ws = req.workspaceId;
  const { from, to } = parseRange(req.query, { defaultDays: 30 });
  const inRange = { $gte: from, $lte: to };

  const [leadsByStatus, leadsBySource, leadsByDay, dealsByStage, won, leadsInRange, openTasks, overdueTasks, doneInRange, contacts, companies] =
    await Promise.all([
      leadRepo.aggregate(ws, [{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      leadRepo.aggregate(ws, [{ $match: { createdAt: inRange } }, { $group: { _id: '$source', count: { $sum: 1 } } }]),
      leadRepo.aggregate(ws, [
        { $match: { createdAt: inRange } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      dealRepo.aggregate(ws, [{ $group: { _id: '$stage', count: { $sum: 1 }, value: { $sum: '$value' } } }]),
      dealRepo.aggregate(ws, [
        { $match: { stage: 'won', closedAt: inRange } },
        { $group: { _id: null, count: { $sum: 1 }, value: { $sum: '$value' } } },
      ]),
      leadRepo.count(ws, { createdAt: inRange }),
      taskRepo.count(ws, { status: { $in: OPEN_TASK_STATUSES } }),
      taskRepo.count(ws, { status: { $in: OPEN_TASK_STATUSES }, dueAt: { $lt: new Date() } }),
      taskRepo.count(ws, { status: 'completed', completedAt: inRange }),
      contactRepo.count(ws),
      companyRepo.count(ws),
    ]);

  const stages = toMap(dealsByStage, true);
  const openPipelineValue = Object.entries(stages)
    .filter(([stage]) => !['won', 'lost'].includes(stage))
    .reduce((sum, [, s]) => sum + s.value, 0);

  res.json({
    data: {
      range: { from, to },
      leads: { byStatus: toMap(leadsByStatus), bySource: toMap(leadsBySource), byDay: leadsByDay.map((d) => ({ date: d._id, count: d.count })), newInRange: leadsInRange },
      deals: { byStage: stages, openPipelineValue, won: { count: won[0]?.count || 0, value: won[0]?.value || 0 } },
      tasks: { open: openTasks, overdue: overdueTasks, completedInRange: doneInRange },
      totals: { contacts, companies },
    },
  });
}

// ---- CSV export (streamed, so memory stays flat regardless of size)
const EXPORTS = {
  leads: { repo: leadRepo, columns: ['name', 'email', 'phone', 'company', 'source', 'status', 'value', 'assignedTo', 'createdAt'] },
  contacts: { repo: contactRepo, columns: ['name', 'email', 'phone', 'title', 'source', 'assignedTo', 'createdAt'] },
  companies: { repo: companyRepo, columns: ['name', 'website', 'industry', 'phone', 'assignedTo', 'createdAt'] },
  deals: { repo: dealRepo, columns: ['title', 'value', 'currency', 'stage', 'expectedCloseDate', 'closedAt', 'assignedTo', 'createdAt'] },
};

function csvCell(value) {
  if (value === undefined || value === null) return '';
  let s = value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function exportCsv(req, res) {
  const config = EXPORTS[req.params.resource];
  if (!config) throw new AppError(404, 'NOT_FOUND', 'Unknown export. Use leads, contacts, companies or deals.');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${req.params.resource}.csv"`);
  res.write(`${config.columns.join(',')}\r\n`);

  for await (const row of config.repo.find(req.workspaceId).sort({ createdAt: -1 }).lean().cursor()) {
    if (res.destroyed) break;
    const ok = res.write(`${config.columns.map((c) => csvCell(row[c])).join(',')}\r\n`);
    if (!ok) await new Promise((resolve) => res.once('drain', resolve));
  }
  res.end();
}

module.exports = { summary, exportCsv };
