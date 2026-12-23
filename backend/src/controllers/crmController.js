const AppError = require('../utils/AppError');
const realtime = require('../realtime');
const { parseRange } = require('../utils/dateRange');
const { createCrud, notFound } = require('./crudFactory');
const crmEvents = require('../services/crmEvents');
const activityService = require('../services/activityService');
const { assertRecordExists } = require('../services/recordLookup');
const { userRepo, leadRepo, contactRepo, companyRepo, dealRepo, taskRepo, activityRepo } = require('../repositories');

const assignee = { assignedTo: userRepo };
const assignToCreator = { assignedTo: (req) => req.auth.userId };
const FINAL_STAGES = ['won', 'lost'];
const hooksFor = (kind) => ({ created: (doc, req) => crmEvents.created(kind, doc, req), updated: (doc, before, req) => crmEvents.updated(kind, doc, before, req) });

const leads = createCrud({
  name: 'lead',
  hooks: hooksFor('lead'),
  repo: leadRepo,
  searchFields: ['name', 'email', 'phone', 'company'],
  filterFields: ['status', 'source', 'assignedTo'],
  sortFields: ['name', 'value'],
  refs: assignee,
  defaults: assignToCreator,
  uniqueEmail: true,
});

const contacts = createCrud({
  name: 'contact',
  hooks: hooksFor('contact'),
  repo: contactRepo,
  searchFields: ['name', 'email', 'phone'],
  filterFields: ['companyId', 'source', 'assignedTo'],
  sortFields: ['name'],
  refs: { ...assignee, companyId: companyRepo },
  defaults: assignToCreator,
  uniqueEmail: true,
});

const companies = createCrud({
  name: 'company',
  hooks: hooksFor('company'),
  repo: companyRepo,
  searchFields: ['name', 'industry', 'website'],
  filterFields: ['assignedTo'],
  sortFields: ['name'],
  refs: assignee,
  defaults: assignToCreator,
});

const deals = createCrud({
  name: 'deal',
  hooks: hooksFor('deal'),
  stamp: true,
  repo: dealRepo,
  searchFields: ['title'],
  filterFields: ['stage', 'contactId', 'companyId', 'assignedTo'],
  sortFields: ['value', 'expectedCloseDate'],
  refs: { ...assignee, contactId: contactRepo, companyId: companyRepo },
  defaults: assignToCreator,
  // closedAt is stamped only when a deal actually moves into a final stage.
  transform(body, existing, req) {
    if (body.stage && body.stage !== existing?.stage) {
      const final = FINAL_STAGES.includes(body.stage);
      body.closedAt = final ? new Date() : null;
      body.closedBy = final ? req.auth.userId : null;
    }
  },
});

const tasks = createCrud({
  name: 'task',
  hooks: hooksFor('task'),
  stamp: true,
  repo: taskRepo,
  searchFields: ['title'],
  filterFields: ['status', 'type', 'priority', 'assignedTo', 'createdBy', 'relatedTo.id'],
  sortFields: ['dueAt', 'priority'],
  refs: assignee,
  defaults: assignToCreator,
  transform(body, existing) {
    if (body.status && body.status !== existing?.status) body.completedAt = body.status === 'completed' ? new Date() : null;
    if (body.relatedTo === null) {
      delete body.relatedTo;
      body.$unset = { relatedTo: '' };
    }
  },
  verify: (body, req) => assertRecordExists(req.workspaceId, body.relatedTo),
});

// Everything scheduled in a window: tasks with a due date plus future follow-ups and meetings logged as activities.
// Both are returned as one flat list of calendar entries, sorted by start time.
async function calendar(req, res) {
  if (!req.query.from || !req.query.to) throw new AppError(400, 'VALIDATION_ERROR', '"from" and "to" are required.');
  const { from, to } = parseRange(req.query, { maxDays: 62 });

  const person = typeof req.query.assignedTo === 'string' ? (req.query.assignedTo === 'me' ? req.auth.userId : req.query.assignedTo) : null;
  const taskFilter = { dueAt: { $gte: from, $lte: to } };
  const activityFilter = { type: { $in: ['follow_up', 'meeting'] }, scheduledAt: { $gte: from, $lte: to } };
  if (person) {
    taskFilter.assignedTo = person;
    activityFilter.actorId = person;
  }

  const [tasks, activities] = await Promise.all([
    taskRepo.find(req.workspaceId, taskFilter).sort({ dueAt: 1 }).limit(1000),
    activityRepo.find(req.workspaceId, activityFilter).sort({ scheduledAt: 1 }).limit(1000),
  ]);

  const entries = [
    ...tasks.map((t) => ({
      id: t.id, source: 'task', type: t.type, title: t.title, status: t.status, priority: t.priority,
      start: t.dueAt, end: t.endAt, hasTime: t.hasDueTime, assignedTo: t.assignedTo, relatedTo: t.relatedTo?.id ? t.relatedTo : null,
    })),
    ...activities.map((a) => ({
      id: a.id, source: 'activity', type: a.type, title: a.summary, status: null, priority: null,
      start: a.scheduledAt, end: null, hasTime: true, assignedTo: a.actorId, relatedTo: a.relatedTo,
    })),
  ].sort((x, y) => new Date(x.start) - new Date(y.start));

  res.json({ data: entries });
}

// Turns a lead into a contact (and optionally a deal) and marks the lead converted.
async function convertLead(req, res) {
  const ws = req.workspaceId;
  const lead = await leadRepo.findById(ws, req.params.id);
  if (!lead) throw notFound('lead');
  if (lead.status === 'converted') throw new AppError(409, 'ALREADY_CONVERTED', 'This lead has already been converted.');

  // Reuse an existing contact with the same email instead of creating a duplicate.
  const existingContact = lead.email ? (await contactRepo.find(ws, { email: lead.email }).limit(1))[0] : null;
  const contact = existingContact || await contactRepo.create(ws, {
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    source: lead.source,
    assignedTo: lead.assignedTo,
  });

  let deal = null;
  if (req.body?.deal) {
    deal = await dealRepo.create(ws, {
      title: req.body.deal.title,
      value: req.body.deal.value ?? lead.value ?? 0,
      contactId: contact._id,
      assignedTo: lead.assignedTo,
      source: lead.source,
    });
  }

  lead.status = 'converted';
  lead.convertedContactId = contact._id;
  await lead.save();

  realtime.emit(ws, 'lead.updated', lead);
  if (!existingContact) realtime.emit(ws, 'contact.created', contact);
  if (deal) realtime.emit(ws, 'deal.created', deal);

  const actorId = req.auth.userId;
  await activityService.logSystem(ws, { event: 'lead.converted', relatedTo: { kind: 'lead', id: lead._id }, actorId, summary: 'Lead converted to a contact', metadata: { contactId: contact.id, dealId: deal?.id } });
  if (!existingContact) await activityService.logSystem(ws, { event: 'contact.created', relatedTo: { kind: 'contact', id: contact._id }, actorId, summary: 'Contact created from a lead', metadata: { leadId: lead.id } });
  if (deal) await activityService.logSystem(ws, { event: 'deal.created', relatedTo: { kind: 'deal', id: deal._id }, actorId, summary: 'Deal created from a lead', metadata: { leadId: lead.id } });

  res.status(201).json({ data: { lead, contact, deal } });
}

module.exports = { leads, contacts, companies, deals, tasks, calendar, convertLead };
