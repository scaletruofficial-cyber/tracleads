require('dotenv').config();
const { z } = require('zod');

const optional = z.string().optional().transform((v) => v || undefined);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  APP_URL: z.string().default('http://localhost:5173'), // frontend, used in email links
  API_URL: z.string().default('http://localhost:5000'), // this API, used for webhook URLs

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  ENCRYPTION_KEY: z
    .string()
    .refine((v) => Buffer.from(v, 'base64').length === 32, 'ENCRYPTION_KEY must be 32 bytes, base64-encoded'),

  SESSION_IDLE_TTL_SECONDS: z.coerce.number().int().positive().default(1800),
  SESSION_ABSOLUTE_TTL_SECONDS: z.coerce.number().int().positive().default(2592000),
  SESSION_MAX_CONCURRENT: z.coerce.number().int().positive().default(5),

  LOGIN_LOCK_THRESHOLD: z.coerce.number().int().positive().default(5),
  // Logins between these UTC hours (inclusive start, exclusive end) are flagged as odd-hour.
  RISK_ODD_HOUR_START: z.coerce.number().int().min(0).max(23).default(22),
  RISK_ODD_HOUR_END: z.coerce.number().int().min(0).max(23).default(5),

  TRIAL_DAYS: z.coerce.number().int().positive().default(14),
  DEFAULT_CURRENCY: z.string().length(3).default('NGN'),

  POSTMARK_TOKEN: optional,
  EMAIL_FROM: z.string().default('Tracleads <no-reply@tracleads.app>'),
  SENTRY_DSN: optional,
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

const env = parsed.data;

module.exports = Object.freeze({
  ...env,
  isProduction: env.NODE_ENV === 'production',
  corsOrigins: env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean),
});
