import "server-only";
import type { Db } from "mongodb";
import { getTrustedProxyHops } from "@/lib/env";
import { clientIpFromForwardedFor } from "./client-ip";
import { hmacIdentifier } from "./hashing";
import { hitRateLimit } from "./rate-limit";

/**
 * Per-client limit for public read endpoints (search suggestions, directory
 * letters). Uses the same privacy rules as guest votes (D-023): the client IP
 * is used only behind a verified proxy (TRUSTED_PROXY_HOPS ≥ 1), is HMAC-hashed
 * with a per-UTC-day purpose, and lives in `rate_limits` for at most the window.
 * With no trusted IP there is no per-client identity, so no limit is applied;
 * these endpoints are bounded instead (short input, small indexed result sets).
 */
export async function checkIpRateLimit(
  db: Db,
  request: Request,
  scope: string,
  limit: number,
  windowSeconds: number,
  now = new Date(),
): Promise<{ allowed: true } | { allowed: false; retryAt: Date }> {
  const ip = clientIpFromForwardedFor(request.headers.get("x-forwarded-for"), getTrustedProxyHops());
  if (!ip) return { allowed: true };
  const day = now.toISOString().slice(0, 10);
  const key = `${scope}-ip${windowSeconds}:${hmacIdentifier(`ratelimit-ip:${day}`, ip)}`;
  const result = await hitRateLimit(db, { key, limit, windowSeconds }, now);
  return result.allowed ? { allowed: true } : { allowed: false, retryAt: result.resetAt };
}
