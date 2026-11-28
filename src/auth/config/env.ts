import { z } from "zod";

const schema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1),
  DASHBOARD_ORIGIN: z.string().url(),
  JWT_ACCESS_SECRET: z.string().min(32),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(60)
    .max(3600)
    .default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(7).max(30).default(14),
  REFRESH_COOKIE_NAME: z.string().default("notify_refresh"),
  COOKIE_SECURE: z
    .string()
    .default("false")
    .transform((v) => v === "true"),
  CSRF_SECRET: z.string().min(32),
  REALTIME_LIVE_SECRET: z.string().min(32),
  REALTIME_TEST_SECRET: z.string().min(32),
  REALTIME_KID: z.string().min(1).default("rt-v1"),
  REALTIME_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(60)
    .max(3600)
    .default(3600),
  API_KEY_PEPPER: z.string().min(32),
});
export const env = schema.parse(process.env);
