const BaseRepository = require('./baseRepository');

// Tenant-scoped repositories: the only sanctioned way to touch tenant data.
// Raw model access is reserved for login, ingest, webhooks and the platform admin API,
// where the tenant is derived from the credential rather than the session.
const repo = (modelName) => new BaseRepository(require(`../models/${modelName}`));

module.exports = {
  BaseRepository,
  userRepo: repo('User'),
  leadRepo: repo('Lead'),
  contactRepo: repo('Contact'),
  companyRepo: repo('Company'),
  dealRepo: repo('Deal'),
  taskRepo: repo('Task'),
  activityRepo: repo('Activity'),
  notificationRepo: repo('Notification'),
  integrationRepo: repo('Integration'),
  inviteRepo: repo('Token'),
  auditRepo: repo('AuditLog'),
};
