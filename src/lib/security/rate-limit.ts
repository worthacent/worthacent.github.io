import "server-only";
import type { Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { isDuplicateKeyError } from "@/lib/db/model-helpers";

/**
 * Fixed-window rate limiter stored in MongoDB (D-008). Counters expire through a TTL index.
 *
 * `key` must already be a non-reversible identifier: an HMAC of an anonymous
 * session ID, or (approved 2026-12-12, D-023) an HMAC of the client IP built by
 * features/verification/vote-rate-limit.ts. Raw IP addresses must never be
 * passed here. The key format rejects dotted or colon-separated IPs.
 *
 * Lifetime: windows are at most 24 hours, and every record's expiresAt is its
 * window end (≤ 24h). MongoDB's TTL monitor deletes records after that, but it
 * runs only about once a minute and can lag. Expiry is therefore ALSO enforced
 * here: a record whose expiresAt has passed is never counted (see below).
 */

const KEY_PATTERN = /^[a-z0-9_-]{1,32}:[A-Za-z0-9_:-]{1,120}$/;

export type RateLimitResult = { allowed: boolean; count: number; limit: number; resetAt: Date };

export async function hitRateLimit(
  db: Db,
  params: { key: string; limit: number; windowSeconds: number },
  now = new Date(),
): Promise<RateLimitResult> {
  const { key, limit, windowSeconds } = params;
  if (!KEY_PATTERN.test(key)) throw new Error("Invalid rate-limit key format");
  if (!Number.isInteger(limit) || limit < 1) throw new Error("limit must be a positive integer");
  if (!Number.isInteger(windowSeconds) || windowSeconds < 1 || windowSeconds > 86_400) {
    throw new Error("windowSeconds must be 1..86400");
  }
  const windowMs = windowSeconds * 1000;
  const windowStart = Math.floor(now.getTime() / windowMs) * windowMs;
  const resetAt = new Date(windowStart + windowMs);
  const id = `${key}:${windowStart}`;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const doc = await col(db, "rate_limits").findOneAndUpdate(
        { _id: id },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt: resetAt } },
        { upsert: true, returnDocument: "after" },
      );
      if (doc && doc.expiresAt.getTime() <= now.getTime()) {
        // Defensive: a record past its expiry (TTL deletion pending) must not count.
        // Not reachable with window-scoped ids, but enforced in case ids or clocks change.
        await col(db, "rate_limits").updateOne({ _id: id }, { $set: { count: 1, expiresAt: resetAt } });
        return { allowed: 1 <= limit, count: 1, limit, resetAt };
      }
      const count = doc?.count ?? 1;
      return { allowed: count <= limit, count, limit, resetAt };
    } catch (err) {
      // Concurrent first hits in the same window: retry as an increment.
      if (!isDuplicateKeyError(err) || attempt === 1) throw err;
    }
  }
  throw new Error("unreachable");
}

export type RateLimitRule = { key: string; limit: number; windowSeconds: number };

/**
 * Applies several limits (e.g. per-session and per-IP, short and long windows).
 * The request is allowed only if every limit allows it. retryAt is the latest
 * reset among the limits that blocked it.
 */
export async function hitRateLimits(db: Db, rules: RateLimitRule[], now = new Date()): Promise<{ allowed: boolean; retryAt?: Date; results: RateLimitResult[] }> {
  const results = await Promise.all(rules.map((r) => hitRateLimit(db, r, now)));
  const blocked = results.filter((r) => !r.allowed);
  return {
    allowed: blocked.length === 0,
    ...(blocked.length ? { retryAt: new Date(Math.max(...blocked.map((b) => b.resetAt.getTime()))) } : {}),
    results,
  };
}

/**
 * One-time claim (Phase 8A, D-077): returns true the first time `key` is
 * claimed, and false for every later claim until `ttlSeconds` after the first.
 * Unlike the fixed windows above, the lifetime starts at the claim itself, so
 * a claim made at the end of a window still blocks a repeat right after it.
 * Atomic: two concurrent claims of the same key cannot both succeed (the
 * unique _id decides). Stored in `rate_limits` with the same TTL clean-up;
 * `key` follows the same rules (an HMAC, never a raw value).
 */
export async function claimOnce(db: Db, key: string, ttlSeconds: number, now = new Date()): Promise<boolean> {
  if (!KEY_PATTERN.test(key)) throw new Error("Invalid rate-limit key format");
  if (!Number.isInteger(ttlSeconds) || ttlSeconds < 1 || ttlSeconds > 86_400) throw new Error("ttlSeconds must be 1..86400");
  const id = `${key}:once`;
  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
  try {
    await col(db, "rate_limits").insertOne({ _id: id, count: 1, expiresAt });
    return true;
  } catch (err) {
    if (!isDuplicateKeyError(err)) throw err;
  }
  // Already claimed. Only an expired claim (TTL deletion pending) may be taken over, atomically.
  const r = await col(db, "rate_limits").updateOne({ _id: id, expiresAt: { $lte: now } }, { $set: { count: 1, expiresAt } });
  return r.modifiedCount === 1;
}

/** Releases a claim made by claimOnce (for example when the claimed action failed). */
export async function releaseClaim(db: Db, key: string): Promise<void> {
  if (!KEY_PATTERN.test(key)) throw new Error("Invalid rate-limit key format");
  await col(db, "rate_limits").deleteOne({ _id: `${key}:once` });
}
