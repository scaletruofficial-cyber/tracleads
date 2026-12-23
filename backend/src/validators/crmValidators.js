const { z } = require('zod');
const { LEAD_STATUSES, DEAL_STAGES, TASK_TYPES, TASK_STATUSES, TASK_PRIORITIES, RELATED_KINDS, MANUAL_ACTIVITY_TYPES, NOTIFICATION_CATEGORIES } = require('../constants/crm');

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');
const text = (max) => z.string().trim().max(max);
const name = (max) => z.string().trim().min(1).max(max);
const email = z.string().trim().toLowerCase().email().max(254);
const money = z.number().min(0).max(1e12);
const date = z
  .string()
  .refine((s) => !Number.isNaN(Date.parse(s)), 'Invalid date')
  .transform((s) => new Date(s));

// Each resource: a create schema (strict about required fields) and an update schema (everything optional).
// The frontend sends null for a blank optional field. On create, null is the same as "not provided";
// on update it clears the field. Enum fields (status, stage) never accept null.
const acceptNull = (schema) => {
  if (!schema.isOptional()) return schema;
  const inner = schema.unwrap();
  return inner instanceof z.ZodEnum || inner.isNullable() ? schema : inner.nullable().optional();
};
const dropNulls = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== null));

const resource = (rawShape) => {
  const shape = Object.fromEntries(Object.entries(rawShape).map(([k, v]) => [k, acceptNull(v)]));
  return {
    create: z.object(shape).transform(dropNulls),
    update: z.object(shape).partial(),
  };
};

module.exports = {
  lead: resource({
    name: name(100),
    email: email.optional(),
    phone: text(30).optional(),
    company: text(100).optional(),
    source: text(50).optional(),
    status: z.enum(LEAD_STATUSES).optional(),
    value: money.optional(),
    notes: text(5000).optional(),
    assignedTo: objectId.nullable().optional(),
  }),

  contact: resource({
    name: name(100),
    email: email.optional(),
    phone: text(30).optional(),
    title: text(100).optional(),
    notes: text(5000).optional(),
    companyId: objectId.nullable().optional(),
    assignedTo: objectId.nullable().optional(),
  }),

  company: resource({
    name: name(150),
    website: text(200).optional(),
    industry: text(100).optional(),
    phone: text(30).optional(),
    notes: text(5000).optional(),
    assignedTo: objectId.nullable().optional(),
  }),

  deal: resource({
    title: name(150),
    value: money.optional(),
    currency: z.string().length(3).optional(),
    stage: z.enum(DEAL_STAGES).optional(),
    expectedCloseDate: date.nullable().optional(),
    notes: text(5000).optional(),
    contactId: objectId.nullable().optional(),
    companyId: objectId.nullable().optional(),
    assignedTo: objectId.nullable().optional(),
  }),

  task: (() => {
    const shape = {
      title: name(150),
      description: text(5000).optional(),
      type: z.enum(TASK_TYPES).optional(),
      status: z.enum(TASK_STATUSES).optional(),
      priority: z.enum(TASK_PRIORITIES).optional(),
      dueAt: date.nullable().optional(),
      hasDueTime: z.boolean().optional(),
      endAt: date.nullable().optional(),
      assignedTo: objectId.nullable().optional(),
      relatedTo: z.object({ kind: z.enum(RELATED_KINDS), id: objectId }).nullable().optional(),
    };
    const needsDate = (b) => !(b.hasDueTime === true && b.dueAt === null);
    const msg = { message: 'A due time needs a due date.', path: ['hasDueTime'] };
    return { create: z.object(shape).refine((b) => !(b.hasDueTime && !b.dueAt), msg), update: z.object(shape).partial().refine(needsDate, msg) };
  })(),

  activity: {
    create: z.object({
      type: z.enum(MANUAL_ACTIVITY_TYPES),
      summary: name(200),
      body: text(5000).optional(),
      relatedTo: z.object({ kind: z.enum(RELATED_KINDS), id: objectId }),
      occurredAt: date.optional(),
      scheduledAt: date.nullable().optional(),
    }),
    // Type and linked record are fixed once logged.
    update: z.object({ summary: name(200), body: text(5000), occurredAt: date, scheduledAt: date.nullable() }).partial(),
  },

  notificationPrefs: z
    .object(Object.fromEntries(NOTIFICATION_CATEGORIES.map((c) => [c, z.boolean()])))
    .partial()
    .refine((b) => Object.keys(b).length > 0, 'Provide at least one category.'),

  convertLead: z.object({
    deal: z.object({ title: name(150), value: money.optional() }).optional(),
  }),
};
