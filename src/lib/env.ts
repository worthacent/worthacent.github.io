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

// ── Accounts (Phase 7, D-071) ────────────────────────────────────────

const authEnvSchema = z.object({
  BETTER_AUTH_SECRET: z
    .string({ error: "is required" })
    .min(32, "must be at least 32 characters (generate with: openssl rand -base64 48)"),
  BETTER_AUTH_URL: z
    .string({ error: "is required" })
    .url("must be an absolute URL such as https://worthacent.com")
    .refine((v) => /^https?:\/\//.test(v), "must start with http:// or https://"),
});

export type AuthEnv = { secret: string; baseURL: string; origin: string; secureCookies: boolean };

/**
 * Better Auth telemetry is off in code (telemetry.enabled = false), but the
 * library ALSO turns it on when BETTER_AUTH_TELEMETRY is truthy, whatever the
 * code says. Refuse to start in that case so usage data can never be sent by
 * an environment variable alone.
 */
export function assertAuthTelemetryDisabled(env: NodeJS.ProcessEnv = process.env): void {
  const raw = (env.BETTER_AUTH_TELEMETRY ?? "").trim().toLowerCase();
  if (raw && !["0", "false", "no", "off"].includes(raw)) {
    throw new EnvError("BETTER_AUTH_TELEMETRY must not enable telemetry. Remove it or set it to 0.");
  }
  if (env.BETTER_AUTH_TELEMETRY_ENDPOINT) {
    throw new EnvError("BETTER_AUTH_TELEMETRY_ENDPOINT must not be set.");
  }
}

let authEnvCache: AuthEnv | undefined;

export function getAuthEnv(): AuthEnv {
  if (authEnvCache) return authEnvCache;
  assertAuthTelemetryDisabled();
  const parsed = authEnvSchema.safeParse({
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
  });
  if (!parsed.success) throw new EnvError(`Invalid accounts environment: ${formatIssues(parsed.error)}`);
  const url = new URL(parsed.data.BETTER_AUTH_URL);
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") {
    throw new EnvError("Invalid accounts environment: BETTER_AUTH_URL must use https in production");
  }
  authEnvCache = {
    secret: parsed.data.BETTER_AUTH_SECRET,
    baseURL: url.origin,
    origin: url.origin,
    secureCookies: url.protocol === "https:",
  };
  return authEnvCache;
}

// ── Email (Phase 7, D-071) ──────────────────────────────────────────

export type EmailEnv =
  | { transport: "disabled" }
  | { transport: "outbox"; from: string }
  | {
      transport: "smtp";
      from: string;
      host: string;
      port: number;
      /** true: implicit TLS (port 465). false: STARTTLS is REQUIRED (requireTLS). */
      secure: boolean;
      user: string;
      password: string;
    };

const emailFromSchema = z
  .string()
  .min(3)
  .max(200)
  .regex(/^(?:[^<>@\r\n]{1,80} <)?[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>?$/, "must be an address such as WorthACent <no-reply@worthacent.com>");

const smtpSchema = z.object({
  EMAIL_FROM: emailFromSchema,
  SMTP_HOST: z.string({ error: "is required" }).min(1, "is required").max(253).regex(/^[A-Za-z0-9.-]+$/, "must be a host name"),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(465),
  SMTP_SECURE: z.enum(["true", "false"]).default("true"),
  SMTP_USER: z.string({ error: "is required" }).min(1, "is required").max(320),
  SMTP_PASSWORD: z.string({ error: "is required" }).min(1, "is required").max(1000),
});

let emailEnvCache: EmailEnv | undefined;

/**
 * EMAIL_TRANSPORT:
 * - "disabled" (default): no email can be sent, so sign-up and password reset are unavailable.
 * - "outbox": development and automated tests ONLY. Messages are kept in this
 *   process's memory for the local preview page and never leave the machine.
 *   Refused when NODE_ENV is "production".
 * - "smtp": a real SMTP server. TLS is always required (implicit TLS, or STARTTLS
 *   with requireTLS) and certificates are verified.
 */
export function getEmailEnv(env: NodeJS.ProcessEnv = process.env): EmailEnv {
  if (env === process.env && emailEnvCache) return emailEnvCache;
  const transport = (env.EMAIL_TRANSPORT ?? "disabled").trim() || "disabled";
  let result: EmailEnv;
  if (transport === "disabled") {
    result = { transport: "disabled" };
  } else if (transport === "outbox") {
    if (env.NODE_ENV === "production") throw new EnvError("EMAIL_TRANSPORT=outbox is not allowed in production");
    result = { transport: "outbox", from: env.EMAIL_FROM || "WorthACent <no-reply@localhost.test>" };
  } else if (transport === "smtp") {
    const parsed = smtpSchema.safeParse({
      EMAIL_FROM: env.EMAIL_FROM,
      SMTP_HOST: env.SMTP_HOST,
      SMTP_PORT: env.SMTP_PORT || undefined,
      SMTP_SECURE: env.SMTP_SECURE || undefined,
      SMTP_USER: env.SMTP_USER,
      SMTP_PASSWORD: env.SMTP_PASSWORD,
    });
    if (!parsed.success) throw new EnvError(`Invalid email environment: ${formatIssues(parsed.error)}`);
    result = {
      transport: "smtp",
      from: parsed.data.EMAIL_FROM,
      host: parsed.data.SMTP_HOST,
      port: parsed.data.SMTP_PORT,
      secure: parsed.data.SMTP_SECURE === "true",
      user: parsed.data.SMTP_USER,
      password: parsed.data.SMTP_PASSWORD,
    };
  } else {
    throw new EnvError('Invalid EMAIL_TRANSPORT: must be "disabled", "outbox" or "smtp"');
  }
  if (env === process.env) emailEnvCache = result;
  return result;
}

/** Test-only: forget cached account and email settings. */
export function resetAccountEnvCacheForTests(): void {
  authEnvCache = undefined;
  emailEnvCache = undefined;
}
