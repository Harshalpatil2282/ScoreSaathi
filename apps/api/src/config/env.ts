import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: '../../.env' });
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  DATABASE_URL: z.string().default('postgresql://postgres:postgres@localhost:5432/scoresaathi'),
  DIRECT_URL: z.string().optional(),
  JWT_SECRET: z.string().min(16).default('dev-only-change-me-in-production-scoresaathi-secret-key'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  REFRESH_TOKEN_EXPIRES_DAYS: z.coerce.number().int().min(1).max(60).default(7),
  FIELD_ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'FIELD_ENCRYPTION_KEY must be 64 hex characters (32 bytes)')
    .default('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(8).max(14).default(10),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  COOKIE_DOMAIN: z.string().optional(),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  BACKEND_URL: z.string().default('http://localhost:4000'),
  PDF_PARSER_URL: z.string().default('http://localhost:8000'),
  PDF_PARSER_SERVICE_TOKEN: z.string().default(''),
  PDF_PARSER_TIMEOUT_MS: z.coerce.number().int().positive().default(25000),
  GEMINI_API_KEY: z.string().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
  OBJECT_STORAGE_PROVIDER: z.enum(['auto', 's3', 'r2', 'local']).default('auto'),
  OBJECT_STORAGE_ENDPOINT: z.string().default(''),
  OBJECT_STORAGE_BUCKET: z.string().default('scoresaathi-private-reports'),
  OBJECT_STORAGE_ACCESS_KEY: z.string().default(''),
  OBJECT_STORAGE_SECRET_KEY: z.string().default(''),
  OBJECT_STORAGE_REGION: z.string().default('auto'),
  OBJECT_STORAGE_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(30).max(3600).default(300),
  LOCAL_STORAGE_DIR: z.string().default('./storage/reports'),
  MAX_PDF_UPLOAD_MB: z.coerce.number().int().min(1).max(25).default(10),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(200),
  AUTH_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(25),
  AI_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(25),
  PASSWORD_RESET_EXPIRES_MINUTES: z.coerce.number().int().min(5).max(120).default(30),
  EXPOSE_DEV_RESET_TOKEN: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  REMINDER_CRON_ENABLED: z
    .string()
    .optional()
    .transform((v) => v !== 'false'),
});

export const env = envSchema.parse(process.env);
export const isProduction = env.NODE_ENV === 'production';

export const allowedOrigins = env.FRONTEND_URL.split(',')
  .map((o) => o.trim())
  .filter(Boolean);
