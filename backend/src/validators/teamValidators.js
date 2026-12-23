const { z } = require('zod');
const { ROLES } = require('../constants/roles');

// super_admin can never be granted through the API.
const assignableRole = z.enum([ROLES.ADMIN, ROLES.MANAGER, ROLES.SALES_AGENT, ROLES.SUPPORT_STAFF, ROLES.VIEWER]);

module.exports = {
  inviteSchema: z.object({ email: z.string().trim().toLowerCase().email().max(254), role: assignableRole }),
  updateMemberSchema: z.object({ role: assignableRole.optional(), status: z.enum(['active', 'disabled']).optional() }),
};
