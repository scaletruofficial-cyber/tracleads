const activityService = require('./activityService');
const { notify } = require('./notificationService');

// Turns meaningful CRM changes into timeline entries and notifications. Called by the CRUD handlers after a
// successful write. Only meaningful changes count (created, assigned, stage/status changed), never every field edit.

const LABEL = { lead: 'Lead', contact: 'Contact', company: 'Company', deal: 'Deal', task: 'Task' };
const nameOf = (kind, doc) => (kind === 'deal' || kind === 'task' ? doc.title : doc.name);
const sameId = (a, b) => String(a ?? '') === String(b ?? '');
const pretty = (s) => String(s).replace(/_/g, ' ');

// The record a timeline entry belongs to: the record itself, or a task's linked record.
function timelineTarget(kind, doc) {
  if (kind !== 'task') return { kind, id: doc._id };
  return doc.relatedTo?.id ? { kind: doc.relatedTo.kind, id: doc.relatedTo.id } : null;
}

async function created(kind, doc, req) {
  const ws = req.workspaceId;
  const actorId = req.auth.userId;
  const target = timelineTarget(kind, doc);
  if (target) {
    const summary = kind === 'task' ? `Task created: ${doc.title}` : `${LABEL[kind]} created`;
    await activityService.logSystem(ws, { event: `${kind}.created`, relatedTo: target, actorId, summary });
  }
  if (['lead', 'deal', 'task'].includes(kind) && doc.assignedTo && !sameId(doc.assignedTo, actorId)) {
    await notify(ws, {
      recipients: [doc.assignedTo], category: 'assignment', type: `${kind}.assigned`, actorId,
      message: `${LABEL[kind]} "${nameOf(kind, doc)}" was assigned to you.`, entity: { kind, id: doc._id },
    });
  }
}

async function updated(kind, doc, before, req) {
  const ws = req.workspaceId;
  const actorId = req.auth.userId;
  const target = timelineTarget(kind, doc);
  const name = nameOf(kind, doc);
  const entity = { kind, id: doc._id };
  const log = (event, summary, metadata) => target && activityService.logSystem(ws, { event, relatedTo: target, actorId, summary, metadata });

  if (!sameId(before.assignedTo, doc.assignedTo)) {
    if (kind !== 'task') await log(`${kind}.assigned`, `${LABEL[kind]} reassigned`, { from: before.assignedTo, to: doc.assignedTo });
    if (['lead', 'deal', 'task'].includes(kind) && doc.assignedTo) {
      await notify(ws, { recipients: [doc.assignedTo], category: 'assignment', type: `${kind}.assigned`, actorId, message: `${LABEL[kind]} "${name}" was assigned to you.`, entity });
    }
  }

  if (kind === 'lead' && before.status !== doc.status) {
    await log('lead.status_changed', `Status changed from ${pretty(before.status)} to ${pretty(doc.status)}`, { from: before.status, to: doc.status });
  }

  if (kind === 'deal' && before.stage !== doc.stage) {
    const verb = doc.stage === 'won' ? 'won' : doc.stage === 'lost' ? 'lost' : `moved to ${pretty(doc.stage)}`;
    await log('deal.stage_changed', `Stage changed from ${pretty(before.stage)} to ${pretty(doc.stage)}`, { from: before.stage, to: doc.stage });
    await notify(ws, {
      recipients: [doc.assignedTo, doc.createdBy], category: 'deal', type: `deal.${['won', 'lost'].includes(doc.stage) ? doc.stage : 'stage_changed'}`, actorId,
      message: `Deal "${name}" was ${verb}.`, entity,
    });
  }

  if (kind === 'task' && before.status !== doc.status) {
    await log('task.status_changed', `Task "${name}" ${pretty(doc.status)}`, { from: before.status, to: doc.status });
    await notify(ws, {
      recipients: [doc.assignedTo, doc.createdBy], category: 'task', type: 'task.status_changed', actorId,
      message: `Task "${name}" is now ${pretty(doc.status)}.`, entity,
    });
  }
}

module.exports = { created, updated };
