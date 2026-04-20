// WHY: Fail fast. If your app is missing a required env var, you want to
// know immediately at startup — not 3 hours later when a user hits the
// auth endpoint and JWT_SECRET is undefined.
//
// This is a common Node.js pattern: validate config once, export a frozen
// object. Every module that needs config imports this instead of reading
// process.env directly. Single source of truth.

const { z } = require('zod');

const envSchema = z.object({
  DATABASE_URL: z.string(),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
});

// This will throw at startup if validation fails — that's intentional.
// Better to crash here than serve requests with bad config.
const config = envSchema.parse(process.env);

module.exports = Object.freeze(config);
