const Task = require('../models/Task');
const logger = require('../utils/logger');
const { notify } = require('./notificationService');
const { OPEN_TASK_STATUSES } = require('../constants/crm');

// Reminder rule (one rule, applied everywhere):
//   A task is "due" at its dueAt. A task with no time of day is due at the END of its date (UTC).
//   due soon  = it falls due within the next 24 hours
//   overdue   = its due moment has passed (looked back 7 days, so old backlog does not flood anyone)
// Each task fires each reminder once per due date; rescheduling a task re-arms its reminders.
const DAY_MS = 24 * 60 * 60 * 1000;
const SCAN_EVERY_MS = 5 * 60 * 1000;

const dueMoment = (task) => (task.hasDueTime ? task.dueAt.getTime() : task.dueAt.getTime() + DAY_MS);

async function scan(now = new Date()) {
  const tasks = await Task.find({
    status: { $in: OPEN_TASK_STATUSES },
    assignedTo: { $ne: null },
    dueAt: { $gte: new Date(now.getTime() - 8 * DAY_MS), $lte: new Date(now.getTime() + DAY_MS) },
  }).limit(2000).lean();

  let sent = 0;
  for (const task of tasks) {
    const due = dueMoment(task);
    const overdue = due <= now.getTime();
    if (!overdue && due > now.getTime() + DAY_MS) continue;
    if (overdue && due < now.getTime() - 7 * DAY_MS) continue;

    await notify(task.workspaceId, {
      recipients: [task.assignedTo],
      category: 'task',
      type: overdue ? 'task.overdue' : 'task.due_soon',
      message: overdue ? `Task "${task.title}" is overdue.` : `Task "${task.title}" is due soon.`,
      entity: { kind: 'task', id: task._id },
      dedupeKey: `${overdue ? 'overdue' : 'due_soon'}:${task._id}:${task.dueAt.getTime()}`,
    });
    sent += 1;
  }
  return sent;
}

// Single-instance scheduler (matches the single-instance Socket.IO setup). Not started in tests.
function start() {
  const timer = setInterval(() => scan().catch((err) => logger.error('Task reminder scan failed', { error: err.message })), SCAN_EVERY_MS);
  timer.unref();
  return timer;
}

module.exports = { scan, start };
