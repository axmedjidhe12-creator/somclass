const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const { z } = require('zod');

const flag = z.enum(['true', 'false']).default('false').transform((value) => value === 'true');
const duration = z.string().regex(/^\d+[smhd]$/, 'use a number followed by s, m, h or d (e.g. 15m)');
// An empty line in .env means: not set
const optional = (type = z.string()) => z.preprocess((value) => value || undefined, type.optional());
const secret = z
  .string()
  .min(64, 'must be at least 64 characters')
  .refine((value) => !value.startsWith('change_me'), 'is still the example value');

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4100),

    DB_HOST: z.string().min(1).default('localhost'),
    DB_PORT: z.coerce.number().int().positive().default(3306),
    DB_NAME: z.string().min(1),
    DB_USER: z.string().min(1),
    DB_PASSWORD: z.string().default(''),
    // Connections the server keeps open; a dashboard asks several questions at once
    DB_POOL_MAX: z.preprocess((value) => value || undefined, z.coerce.number().int().min(1).max(100).default(5)),

    ACCESS_TOKEN_SECRET: secret,
    ACCESS_TOKEN_EXPIRES_IN: duration.default('15m'),
    REFRESH_TOKEN_EXPIRES_IN: duration.default('7d'),

    // Only read by the first seed; enforced there (see seeds/admin.js).
    DEFAULT_ADMIN_PASSWORD: z.string().optional(),

    CORS_ORIGIN: z
      .string()
      .default('http://localhost:5180')
      .transform((value) => value.split(',').map((origin) => origin.trim().replace(/\/$/, '')).filter(Boolean))
      .refine((origins) => origins.length > 0 && !origins.includes('*'), 'list exact origins, no wildcard'),

    RATE_LIMITING: flag,
    // Platform accounts must sign in with a code from their phone as well
    TWO_FACTOR_REQUIRED: flag,

    // Where problems are reported (utils/alert.js): a webhook, e-mail, or both
    ALERT_WEBHOOK_URL: optional(z.url()),
    ALERT_EMAIL_TO: optional(
      z
        .string()
        .transform((value) => value.split(',').map((address) => address.trim()).filter(Boolean))
        .pipe(z.array(z.email('must be e-mail addresses, separated by commas')).min(1))
    ),
    ALERT_EMAIL_FROM: optional(z.email()),
    // The mail server that sends them; port 465 is TLS, any other uses STARTTLS
    SMTP_HOST: optional(),
    SMTP_PORT: z.preprocess((value) => value || undefined, z.coerce.number().int().min(1).max(65535).default(587)),
    SMTP_USER: optional(),
    SMTP_PASSWORD: optional(),

    // Backups (utils/backup.js)
    BACKUP_KEY: optional(z.string().regex(/^[0-9a-f]{64}$/i, 'must be 64 hexadecimal characters')),
    BACKUP_KEEP_DAYS: z.coerce.number().int().min(7).default(30),
    BACKUP_PING_URL: optional(z.url()),
    BACKUP_S3_ENDPOINT: optional(z.url()),
    BACKUP_S3_BUCKET: optional(),
    BACKUP_S3_ACCESS_KEY_ID: optional(),
    BACKUP_S3_SECRET_ACCESS_KEY: optional(),
    MYSQL_BIN: optional(),

    // The check after a release (scripts/smoke.js): "maamule" of the school DEMO
    SMOKE_PASSWORD: optional(),
  })
  .superRefine((env, ctx) => {
    const fail = (key, message) => ctx.addIssue({ code: 'custom', path: [key], message });

    if (env.BACKUP_S3_BUCKET) {
      for (const key of ['BACKUP_S3_ENDPOINT', 'BACKUP_S3_ACCESS_KEY_ID', 'BACKUP_S3_SECRET_ACCESS_KEY']) {
        if (!env[key]) fail(key, 'is required with BACKUP_S3_BUCKET');
      }
    }

    if (env.ALERT_EMAIL_TO) {
      if (!env.SMTP_HOST) fail('SMTP_HOST', 'is required with ALERT_EMAIL_TO');
      if (!env.ALERT_EMAIL_FROM && !z.email().safeParse(env.SMTP_USER).success) {
        fail('ALERT_EMAIL_FROM', 'is required with ALERT_EMAIL_TO when SMTP_USER is not an e-mail address');
      }
    }
    if (Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASSWORD)) {
      fail(env.SMTP_USER ? 'SMTP_PASSWORD' : 'SMTP_USER', 'SMTP_USER and SMTP_PASSWORD go together');
    }

    if (env.NODE_ENV !== 'production') return;
    if (!env.DB_PASSWORD) fail('DB_PASSWORD', 'is required in production');
    if (env.DB_USER === 'root') fail('DB_USER', 'must not be root in production');
    if (!env.RATE_LIMITING) fail('RATE_LIMITING', 'must be true in production');
    if (!env.TWO_FACTOR_REQUIRED) fail('TWO_FACTOR_REQUIRED', 'must be true in production');
    if (env.CORS_ORIGIN.some((origin) => !origin.startsWith('https://'))) {
      fail('CORS_ORIGIN', 'must be https:// addresses in production');
    }
  });

function parseEnv(source) {
  const result = schema.safeParse(source);
  if (!result.success) {
    // Names and reasons only: never print the values, they may be secrets.
    const lines = result.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  return Object.freeze(result.data);
}

const env = parseEnv(process.env);
module.exports = { env, parseEnv };
