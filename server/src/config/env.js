import 'dotenv/config';
import { z } from 'zod';

/**
 * Centralised, validated configuration.
 * The process refuses to start with a clear message if a required variable is missing/invalid,
 * instead of failing later in some obscure code path.
 */
const bool = z
  .union([z.boolean(), z.string()])
  .transform((v) => v === true || v === 'true' || v === '1');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),

  MONGODB_URI: z.string().optional(),
  USE_IN_MEMORY_DB: bool.default(false),
  SEED_ON_START: bool.default(false),

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  // Comma separated list of allowed browser origins
  CLIENT_URL: z.string().default('http://localhost:5173'),
  // Serve the built React app (client/dist) from Express - single-origin deployment
  SERVE_CLIENT: bool.default(false),
  COOKIE_SECURE: bool.optional(),
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),

  ANTHROPIC_API_KEY: z.string().optional(),
  AI_MODEL: z.string().default('claude-opus-5-5'),
  AI_ENABLED: bool.default(true),

  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().default(500),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().default(20),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    console.error(`   - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

const env = parsed.data;

if (!env.MONGODB_URI && !env.USE_IN_MEMORY_DB && env.NODE_ENV !== 'test') {
  console.error('❌ Set MONGODB_URI, or USE_IN_MEMORY_DB=true for a throwaway local database.');
  process.exit(1);
}

export const config = {
  env: env.NODE_ENV,
  isProd: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test',
  port: env.PORT,
  db: {
    uri: env.MONGODB_URI,
    inMemory: env.USE_IN_MEMORY_DB,
    seedOnStart: env.SEED_ON_START,
  },
  jwt: {
    accessSecret: env.JWT_ACCESS_SECRET,
    refreshSecret: env.JWT_REFRESH_SECRET,
    accessExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
    refreshExpiresIn: env.JWT_REFRESH_EXPIRES_IN,
  },
  cookie: {
    secure: env.COOKIE_SECURE ?? env.NODE_ENV === 'production',
    sameSite: env.COOKIE_SAMESITE,
  },
  clientUrls: env.CLIENT_URL.split(',').map((s) => s.trim()).filter(Boolean),
  serveClient: env.SERVE_CLIENT,
  ai: {
    enabled: env.AI_ENABLED,
    apiKey: env.ANTHROPIC_API_KEY,
    model: env.AI_MODEL,
  },
  rateLimit: {
    windowMs: env.RATE_LIMIT_WINDOW_MS,
    max: env.RATE_LIMIT_MAX,
    authMax: env.AUTH_RATE_LIMIT_MAX,
  },
};
