const ROLES = Object.freeze({
  SUPER_ADMIN: 'super_admin',
  ADMIN: 'admin', // Business Owner / Admin
  MANAGER: 'manager',
  SALES_AGENT: 'sales_agent',
  SUPPORT_STAFF: 'support_staff',
  VIEWER: 'viewer',
});

const ROLE_VALUES = Object.freeze(Object.values(ROLES));

module.exports = { ROLES, ROLE_VALUES };
