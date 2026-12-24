import "dotenv/config";
import os from "node:os";
import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z
    .string()
    .default("http://localhost:3000")
    .transform((val) =>
      val
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
    ),
  REDIS_URL: z.string().url().default("redis://localhost:6379"),
  DATABASE_URL: z
    .string()
    .url()
    .default("postgresql://stranger:stranger_dev@localhost:5432/stranger_chat"),
  SESSION_COOKIE_SECRET: z
    .string()
    .min(16, "SESSION_COOKIE_SECRET must be at least 16 characters")
    .default("dev-only-change-me-to-a-long-random-secret"),
  IP_HASH_SALT: z
    .string()
    .min(8, "IP_HASH_SALT must be at least 8 characters")
    .default("dev-ip-salt-change-me"),
  SERVER_ID: z
    .string()
    .min(1)
    .default(`${os.hostname()}-${process.pid}`),
  TURNSTILE_SECRET_KEY: z.string().optional().default(""),
  REQUIRE_TURNSTILE: z
    .string()
    .optional()
    .transform((val) => val === "true"),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  console.error(
    "Invalid environment configuration:",
    parsed.error.flatten().fieldErrors
  );
  process.exit(1);
}

if (
  parsed.data.NODE_ENV === "production" &&
  (parsed.data.SESSION_COOKIE_SECRET.startsWith("dev-only-") ||
    parsed.data.IP_HASH_SALT.startsWith("dev-ip-salt-"))
) {
  console.error(
    "Refusing to start in production with default SESSION_COOKIE_SECRET or IP_HASH_SALT."
  );
  process.exit(1);
}

export const env = parsed.data;
