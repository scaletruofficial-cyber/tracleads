module.exports = Object.freeze({
  LEAD_STATUSES: ['new', 'contacted', 'qualified', 'unqualified', 'converted'],
  OPEN_LEAD_STATUSES: ['new', 'contacted', 'qualified'],
  DEAL_STAGES: ['new', 'qualified', 'proposal', 'negotiation', 'won', 'lost'],
  OPEN_DEAL_STAGES: ['new', 'qualified', 'proposal', 'negotiation'],
  TASK_TYPES: ['task', 'call', 'meeting', 'follow_up'],
  TASK_STATUSES: ['todo', 'in_progress', 'completed', 'cancelled'],
  OPEN_TASK_STATUSES: ['todo', 'in_progress'],
  TASK_PRIORITIES: ['low', 'normal', 'high'],
  RELATED_KINDS: ['lead', 'contact', 'company', 'deal'],
  // Activities people log by hand. "system" entries are written by the server only.
  MANUAL_ACTIVITY_TYPES: ['note', 'call', 'meeting', 'email', 'follow_up'],
  NOTIFICATION_CATEGORIES: ['assignment', 'task', 'deal', 'team'],
});

