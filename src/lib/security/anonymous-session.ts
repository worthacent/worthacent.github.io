import "server-only";
import { randomBytes } from "node:crypto";

/**
 * Anonymous session cookie (D-017, D-063). A random ID with no personal data,
 * set ONLY when a visitor sends coupon feedback (it de-duplicates votes and
 * rate-limits by session). Outbound clicks read it if present, for a per-day
 * dedupe HMAC, but never create it. The raw value is never stored: only
 * HMACs of it (lib/security/hashing.ts).
 */
export const ANON_SESSION_COOKIE = "wac_sid";
export const ANON_SESSION_MAX_AGE = 180 * 86_400;
const PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function newAnonymousSessionId(): string {
  return randomBytes(32).toString("base64url");
}

export function isValidAnonymousSessionId(value: unknown): value is string {
  return typeof value === "string" && PATTERN.test(value);
}

/** Reads the cookie from a Cookie header; malformed values are ignored. */
export function readAnonymousSessionId(cookieHeader: string | null): string | undefined {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === ANON_SESSION_COOKIE) {
      const value = rest.join("=");
      return isValidAnonymousSessionId(value) ? value : undefined;
    }
  }
  return undefined;
}

export function anonymousSessionCookie(value: string, secure: boolean): string {
  return `${ANON_SESSION_COOKIE}=${value}; Path=/; Max-Age=${ANON_SESSION_MAX_AGE}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
}
