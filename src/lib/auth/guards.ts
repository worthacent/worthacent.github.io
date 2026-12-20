import "server-only";
import type { Db } from "mongodb";
import { getAuthEnv, getTrustedProxyHops } from "@/lib/env";
import { clientIpFromForwardedFor } from "@/lib/security/client-ip";
import { hmacIdentifier } from "@/lib/security/hashing";
import { hitRateLimits, type RateLimitRule } from "@/lib/security/rate-limit";

/**
 * Request guards for account and community Server Actions (D-071).
 */

/**
 * Same-origin check, in addition to Next.js's own Origin/Host comparison for
 * Server Actions. A state-changing request must carry an Origin header equal
 * to the configured site origin (BETTER_AUTH_URL). Requests without Origin are
 * refused: every browser that runs this site sends it on POST.
 */
export function isAllowedOrigin(headers: Headers, allowedOrigin: string = getAuthEnv().origin): boolean {
  const origin = headers.get("origin");
  if (!origin || origin === "null") return false;
  try {
    return new URL(origin).origin === allowedOrigin;
  } catch {
    return false;
  }
}

/**
 * Rate-limit scopes. Windows and limits per subject (D-071):
 * - email: an HMAC of the normalized address, so limits follow the target
 *   account (stops password guessing and email flooding even when no IP is known)
 * - user: the signed-in account id
 * - ip: an HMAC of the client IP with a per-UTC-day purpose, ONLY behind a
 *   verified proxy (TRUSTED_PROXY_HOPS ≥ 1, D-023). The raw IP is never stored.
 */
export const LIMITS = {
  "sign-in": { email: [10, 900], ip: [30, 900] },
  "sign-up": { email: [3, 3600], ip: [10, 3600] },
  "forgot-password": { email: [3, 3600], ip: [10, 3600] },
  "resend-verification": { email: [3, 3600], ip: [10, 3600] },
  "reset-password": { ip: [10, 900] },
  "verify-email": { ip: [20, 900] },
  "change-password": { user: [5, 3600] },
  "delete-account": { user: [5, 3600] },
  profile: { user: [10, 3600] },
  sessions: { user: [30, 3600] },
  "submit-offer": { user: [10, 86_400] },
  "submit-review": { user: [10, 86_400] },
  save: { user: [120, 3600] },
  moderate: { user: [600, 3600] },
  // Phase 8 (D-074). "two-factor" is the sign-in code step: no account is
  // signed in yet, so the user subject is the signed challenge cookie (one
  // challenge allows 5 codes in Better Auth; 10 failures lock the account).
  "two-factor": { user: [10, 900], ip: [30, 900] },
  "security-settings": { user: [20, 3600] },
  admin: { user: [300, 3600] },
  // Phase 8B (D-078): actions that need the password again (store merge).
  "admin-sensitive": { user: [10, 900] },
  // Phase 8C (D-079): members reporting published reviews.
  "report-review": { user: [20, 86_400] },
  // Phase 8D (D-080): media uploads (each is decoded and re-encoded on the server).
  "media-upload": { user: [60, 3600] },
} as const satisfies Record<string, Partial<Record<"email" | "user" | "ip", readonly [number, number]>>>;

export type LimitScope = keyof typeof LIMITS;

export function limitRules(
  scope: LimitScope,
  subject: { email?: string; userId?: string; ip?: string; day: string },
): RateLimitRule[] {
  const spec = LIMITS[scope] as Partial<Record<"email" | "user" | "ip", readonly [number, number]>>;
  const rules: RateLimitRule[] = [];
  if (spec.email && subject.email) {
    const [limit, windowSeconds] = spec.email;
    rules.push({ key: `${scope}-e:${hmacIdentifier("ratelimit-email", subject.email.trim().toLowerCase())}`, limit, windowSeconds });
  }
  if (spec.user && subject.userId) {
    const [limit, windowSeconds] = spec.user;
    rules.push({ key: `${scope}-u:${hmacIdentifier("ratelimit-user", subject.userId)}`, limit, windowSeconds });
  }
  if (spec.ip && subject.ip) {
    const [limit, windowSeconds] = spec.ip;
    rules.push({ key: `${scope}-ip:${hmacIdentifier(`ratelimit-ip:${subject.day}`, subject.ip)}`, limit, windowSeconds });
  }
  return rules;
}

export async function checkLimits(
  db: Db,
  headers: Headers,
  scope: LimitScope,
  subject: { email?: string; userId?: string },
  now = new Date(),
): Promise<{ allowed: true } | { allowed: false; retryAt: Date }> {
  const ip = clientIpFromForwardedFor(headers.get("x-forwarded-for"), getTrustedProxyHops());
  const rules = limitRules(scope, { ...subject, ip, day: now.toISOString().slice(0, 10) });
  if (!rules.length) return { allowed: true };
  const result = await hitRateLimits(db, rules, now);
  return result.allowed ? { allowed: true } : { allowed: false, retryAt: result.retryAt! };
}

export function retryMessage(retryAt: Date, now = new Date()): string {
  const minutes = Math.max(1, Math.ceil((retryAt.getTime() - now.getTime()) / 60_000));
  return `Too many attempts. Please try again in ${minutes === 1 ? "a minute" : `${minutes} minutes`}.`;
}
