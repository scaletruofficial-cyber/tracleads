const { ROLES: R } = require('./roles');

const ALL = Object.values(R);
const SALES = [R.SUPER_ADMIN, R.ADMIN, R.MANAGER, R.SALES_AGENT];
const MANAGERS = [R.SUPER_ADMIN, R.ADMIN, R.MANAGER];
const OWNERS = [R.SUPER_ADMIN, R.ADMIN];

// permission -> roles allowed. Checked by middleware/permissions.js.
const PERMISSIONS = Object.freeze({
  'crm:read': ALL,
  'crm:write': SALES,
  'crm:delete': MANAGERS,
  'tasks:write': [...SALES, R.SUPPORT_STAFF],
  'reports:read': MANAGERS,
  'team:read': MANAGERS,
  'team:manage': OWNERS,
  'settings:manage': OWNERS,
  'audit:read': OWNERS,
  'platform:admin': [R.SUPER_ADMIN],
});

module.exports = { PERMISSIONS };
