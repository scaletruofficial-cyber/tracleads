const { z } = require('zod');
const adapters = require('../sync/adapters');

const origin = z.string().url().transform((u) => new URL(u).origin);

module.exports = {
  updateSettingsSchema: z.object({
    name: z.string().trim().min(2).max(100).optional(),
    allowedOrigins: z.array(origin).max(20).optional(),
  }),
  createIntegrationSchema: z.object({
    platform: z.enum(Object.keys(adapters)),
    label: z.string().trim().max(100).optional(),
    secret: z.string().min(8).max(200), // the platform's webhook signing secret
  }),
};
