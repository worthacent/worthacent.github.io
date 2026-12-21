import "server-only";
import type { Db } from "mongodb";
import { z } from "zod";
import { findActiveCouponByOfferId } from "@/features/coupons/repository";
import { findPublishedStoreForOutbound } from "@/features/stores/repository";
import { VOTE_VALUES } from "@/features/verification/model";
import { recordCouponVote } from "@/features/verification/repository";
import { checkGuestVoteRateLimit } from "@/features/verification/vote-rate-limit";
import { getTrustedProxyHops } from "@/lib/env";
import { anonymousSessionCookie, newAnonymousSessionId, readAnonymousSessionId } from "@/lib/security/anonymous-session";
import { clientIpFromForwardedFor } from "@/lib/security/client-ip";
import { couponVoterKey } from "@/lib/security/hashing";

const bodySchema = z.object({ vote: z.enum(VOTE_VALUES) }).strict();
const MAX_BODY_BYTES = 256;

function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Robots-Tag": "noindex", ...extra },
  });
}

/**
 * Same-origin check for this state-changing endpoint (CSRF): browsers always
 * send Origin on a cross-origin or same-origin POST made with fetch().
 *
 * The Origin host must equal the host the browser addressed (the Host header)
 * or the host in the request URL. `request.url` alone is not enough: the server
 * can rebuild it with another name for itself (Phase 9 finding, D-082: `next dev
 * --hostname 127.0.0.1` reports "localhost", so genuine votes were refused), and
 * a reverse proxy can do the same. A cross-site request carries the other site's
 * Origin with our Host, so it is still refused.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") return false;
  try {
    const host = new URL(origin).host;
    if (!host) return false;
    const addressed = request.headers.get("host");
    return host === new URL(request.url).host || (addressed !== null && host === addressed.trim().toLowerCase());
  } catch {
    return false;
  }
}

/**
 * POST /api/offers/{offerId}/vote/ — "Did this code work?" (§12, D-017, D-023).
 * One vote per anonymous session per coupon; a repeat vote changes it. Votes
 * are shopper feedback only: they never change a coupon's verification status.
 */
export async function handleCouponVote(db: Db, request: Request, offerId: string, now = new Date()): Promise<Response> {
  if (!isSameOrigin(request)) return json(403, { error: "forbidden" });
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) return json(415, { error: "unsupported_media_type" });

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return json(413, { error: "too_large" });
  let parsed: z.infer<typeof bodySchema>;
  try {
    parsed = bodySchema.parse(JSON.parse(raw));
  } catch {
    return json(400, { error: "invalid_vote" });
  }

  const coupon = await findActiveCouponByOfferId(db, offerId, now);
  // Feedback is collected only for live offers with a code ("Did this code work?").
  if (!coupon?.code) return json(404, { error: "offer_not_found" });
  const store = await findPublishedStoreForOutbound(db, { id: coupon.storeId });
  if (!store) return json(404, { error: "offer_not_found" });

  const existing = readAnonymousSessionId(request.headers.get("cookie"));
  const sessionId = existing ?? newAnonymousSessionId();
  const setCookie: Record<string, string> = existing ? {} : { "Set-Cookie": anonymousSessionCookie(sessionId, process.env.NODE_ENV === "production") };

  const clientIp = clientIpFromForwardedFor(request.headers.get("x-forwarded-for"), getTrustedProxyHops());
  const limit = await checkGuestVoteRateLimit(db, { anonymousSessionId: sessionId, ...(clientIp ? { clientIp } : {}) }, now);
  if (!limit.allowed) {
    const retry = limit.retryAt ? Math.max(1, Math.ceil((limit.retryAt.getTime() - now.getTime()) / 1000)) : 60;
    return json(429, { error: "rate_limited" }, { ...setCookie, "Retry-After": String(retry) });
  }

  const outcome = await recordCouponVote(db, { couponId: coupon._id, voterKey: couponVoterKey({ anonymousSessionId: sessionId }), vote: parsed.vote }, now);
  return json(200, { ok: true, vote: parsed.vote, outcome }, setCookie);
}
