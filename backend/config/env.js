const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const { z } = require('zod');

const flag = z.enum(['true', 'false']).default('false').transform((value) => value === 'true');
const duration = z.string().regex(/^\d+[smhd]$/, 'use a number followed by s, m, h or d (e.g. 15m)');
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
  })
  .superRefine((env, ctx) => {
    const fail = (key, message) => ctx.addIssue({ code: 'custom', path: [key], message });

    if (env.NODE_ENV === 'production' && !env.DB_PASSWORD) {
      fail('DB_PASSWORD', 'is required in production');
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
