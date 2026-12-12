import "server-only";
import { createHmac } from "node:crypto";
import { getHashSecret } from "@/lib/env";

/**
 * Keyed one-way hash for anonymous identifiers (for example a random
 * anonymous-session cookie ID). The raw identifier is never stored. Without
 * HASH_SECRET the stored value cannot be linked back to the cookie.
 */
export function hmacIdentifier(purpose: string, value: string, secret: string = getHashSecret()): string {
  return createHmac("sha256", secret).update(`${purpose}\u0000${value}`).digest("base64url");
}

/** Voter key for coupon votes: `u:<userId>` for signed-in users, `a:<hmac>` for anonymous sessions. */
export function couponVoterKey(input: { userId: string } | { anonymousSessionId: string }, secret?: string): string {
  if ("userId" in input) return `u:${input.userId}`;
  return `a:${hmacIdentifier("coupon-vote", input.anonymousSessionId, secret)}`;
}

/**
 * Click dedupe key: an anonymous session ID hashed together with the UTC day,
 * so keys cannot be linked across days.
 */
export function clickDedupeKey(anonymousSessionId: string, at: Date, secret?: string): string {
  const day = at.toISOString().slice(0, 10);
  return hmacIdentifier(`click:${day}`, anonymousSessionId, secret);
}
