import "server-only";
import { z } from "zod";

/**
 * Server-side environment variables, validated with Zod.
 *
 * Values are parsed lazily, so a module that never touches the database does not
 * need MongoDB variables. Error messages name the variable and the rule that
 * failed. They never echo the value, so a connection string cannot leak into
 * logs.
 */

const dbEnvSchema = z.object({
  MONGODB_URI: z
    .string({ error: "is required" })
    .min(1, "is required")
    .refine(
      (v) => v.startsWith("mongodb://") || v.startsWith("mongodb+srv://"),
      "must start with mongodb:// or mongodb+srv://",
    ),
  MONGODB_DB: z
    .string({ error: "is required" })
    .regex(/^[A-Za-z0-9_-]{1,63}$/, "must be 1–63 characters: letters, digits, _ or -"),
  MONGODB_MAX_POOL_SIZE: z.coerce.number().int().min(1).max(100).default(10),
  CLICK_EVENT_RETENTION_DAYS: z.coerce.number().int().min(1).max(730).default(90),
});

export type DbEnv = z.infer<typeof dbEnvSchema>;

const hashSecretSchema = z
  .string({ error: "is required" })
  .min(32, "must be at least 32 characters (generate with: openssl rand -base64 48)");

export class EnvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnvError";
  }
}

function formatIssues(error: z.ZodError): string {
  return error.issues.map((i) => `${i.path.join(".") || "value"} ${i.message}`).join("; ");
}

let dbEnvCache: DbEnv | undefined;

export function getDbEnv(): DbEnv {
  if (dbEnvCache) return dbEnvCache;
  const parsed = dbEnvSchema.safeParse({
    MONGODB_URI: process.env.MONGODB_URI,
    MONGODB_DB: process.env.MONGODB_DB,
    MONGODB_MAX_POOL_SIZE: process.env.MONGODB_MAX_POOL_SIZE || undefined,
    CLICK_EVENT_RETENTION_DAYS: process.env.CLICK_EVENT_RETENTION_DAYS || undefined,
  });
  if (!parsed.success) {
    throw new EnvError(`Invalid database environment: ${formatIssues(parsed.error)}`);
  }
  dbEnvCache = parsed.data;
  return dbEnvCache;
}

/** Secret for HMAC hashing of anonymous identifiers (votes, click dedupe, rate-limit keys). */
export function getHashSecret(): string {
  const parsed = hashSecretSchema.safeParse(process.env.HASH_SECRET);
  if (!parsed.success) {
    throw new EnvError(`Invalid HASH_SECRET: ${formatIssues(parsed.error)}`);
  }
  return parsed.data;
}

const trustedProxyHopsSchema = z.coerce.number().int().min(0).max(5);

let warnedAboutProxy = false;

/**
 * Number of trusted reverse proxies in front of the app that append to
 * X-Forwarded-For (see lib/security/client-ip.ts). Default 0 means forwarded
 * headers are never trusted and IP-based rate limiting is disabled.
 */
export function getTrustedProxyHops(): number {
  const raw = process.env.TRUSTED_PROXY_HOPS;
  const parsed = trustedProxyHopsSchema.safeParse(raw === undefined || raw === "" ? 0 : raw);
  if (!parsed.success) throw new EnvError(`Invalid TRUSTED_PROXY_HOPS: ${formatIssues(parsed.error)}`);
  if (parsed.data === 0 && process.env.NODE_ENV === "production" && !warnedAboutProxy) {
    warnedAboutProxy = true;
    console.warn("[security] TRUSTED_PROXY_HOPS is 0: IP-based rate limiting is disabled (session limits still apply).");
  }
  return parsed.data;
}

/** Test-only: forget cached values after process.env changes. */
export function resetEnvCacheForTests(): void {
  dbEnvCache = undefined;
}
