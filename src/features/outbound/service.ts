import "server-only";
import type { Db, ObjectId } from "mongodb";
import { findUsableAffiliateLink } from "@/features/affiliates/repository";
import type { CLICK_TYPES, DESTINATION_KINDS } from "@/features/clicks/model";
import { recordClickEvent } from "@/features/clicks/repository";
import { findActiveCouponByOfferId } from "@/features/coupons/repository";
import { findActiveDealByPublicId } from "@/features/deals/repository";
import { findPublishedStoreForOutbound } from "@/features/stores/repository";
import { clickDedupeKey } from "@/lib/security/hashing";
import { isSafeDestinationUrl } from "@/lib/security/url";

/**
 * Outbound redirects (§12, §13, D-009, D-063). Destinations come ONLY from
 * stored records, never from the request, and are re-checked with
 * isSafeDestinationUrl() at redirect time. Order:
 * - coupon: offer affiliate link → store affiliate link → offer URL → store website
 * - deal:   deal affiliate link → deal URL → store website
 * - store:  store affiliate link → store website
 * An affiliate link is used only when it is active and scoped to this store
 * and offer (no links exist until the owner approves networks, O-9).
 */
export type OutboundTarget = {
  url: string;
  type: (typeof CLICK_TYPES)[number];
  destinationKind: (typeof DESTINATION_KINDS)[number];
  storeId: ObjectId;
  storeSlug: string;
  couponId?: ObjectId;
  dealId?: ObjectId;
  affiliateLinkId?: ObjectId;
};

type Candidate = { url?: string; kind: OutboundTarget["destinationKind"]; affiliateLinkId?: ObjectId };

function firstSafe(candidates: Candidate[]): Candidate | undefined {
  return candidates.find((c) => c.url !== undefined && isSafeDestinationUrl(c.url));
}

export type OutboundResolution = { ok: true; target: OutboundTarget } | { ok: false; storeSlug?: string };

export async function resolveCouponOutbound(db: Db, offerId: unknown, now = new Date()): Promise<OutboundResolution> {
  const coupon = await findActiveCouponByOfferId(db, offerId, now);
  if (!coupon) return { ok: false };
  const store = await findPublishedStoreForOutbound(db, { id: coupon.storeId });
  if (!store) return { ok: false };
  const [offerLink, storeLink] = await Promise.all([
    findUsableAffiliateLink(db, coupon.affiliateLinkId, { storeId: store._id, couponId: coupon._id }),
    findUsableAffiliateLink(db, store.affiliateLinkId, { storeId: store._id }),
  ]);
  const pick = firstSafe([
    { url: offerLink?.url, kind: "offer_affiliate", affiliateLinkId: offerLink?._id },
    { url: storeLink?.url, kind: "store_affiliate", affiliateLinkId: storeLink?._id },
    { url: coupon.destinationUrl, kind: "offer_url" },
    { url: store.websiteUrl, kind: "store_url" },
  ]);
  if (!pick?.url) return { ok: false, storeSlug: store.slug };
  return {
    ok: true,
    target: {
      url: pick.url,
      // A code reveal and a code-less "Get Deal" are different events; neither is a redemption (§12).
      type: coupon.code ? "coupon_reveal" : "deal_out",
      destinationKind: pick.kind,
      storeId: store._id,
      storeSlug: store.slug,
      couponId: coupon._id,
      ...(pick.affiliateLinkId ? { affiliateLinkId: pick.affiliateLinkId } : {}),
    },
  };
}

export async function resolveDealOutbound(db: Db, dealId: unknown, now = new Date()): Promise<OutboundResolution> {
  const deal = await findActiveDealByPublicId(db, dealId, now);
  if (!deal) return { ok: false };
  const store = await findPublishedStoreForOutbound(db, { id: deal.storeId });
  if (!store) return { ok: false };
  const dealLink = await findUsableAffiliateLink(db, deal.affiliateLinkId, { storeId: store._id, dealId: deal._id });
  const pick = firstSafe([
    { url: dealLink?.url, kind: "offer_affiliate", affiliateLinkId: dealLink?._id },
    { url: deal.destinationUrl, kind: "deal_url" },
    { url: store.websiteUrl, kind: "store_url" },
  ]);
  if (!pick?.url) return { ok: false, storeSlug: store.slug };
  return {
    ok: true,
    target: {
      url: pick.url,
      type: "deal_out",
      destinationKind: pick.kind,
      storeId: store._id,
      storeSlug: store.slug,
      dealId: deal._id,
      ...(pick.affiliateLinkId ? { affiliateLinkId: pick.affiliateLinkId } : {}),
    },
  };
}

export async function resolveStoreOutbound(db: Db, storePublicId: unknown): Promise<OutboundResolution> {
  const store = await findPublishedStoreForOutbound(db, { publicId: storePublicId });
  if (!store) return { ok: false };
  const storeLink = await findUsableAffiliateLink(db, store.affiliateLinkId, { storeId: store._id });
  const pick = firstSafe([
    { url: storeLink?.url, kind: "store_affiliate", affiliateLinkId: storeLink?._id },
    { url: store.websiteUrl, kind: "store_url" },
  ]);
  if (!pick?.url) return { ok: false, storeSlug: store.slug };
  return {
    ok: true,
    target: {
      url: pick.url,
      type: "store_visit",
      destinationKind: pick.kind,
      storeId: store._id,
      storeSlug: store.slug,
      ...(pick.affiliateLinkId ? { affiliateLinkId: pick.affiliateLinkId } : {}),
    },
  };
}

/**
 * Requests that must not count as a click: prefetches and previews, and
 * self-declared crawlers. The user agent is only tested here; it is never stored.
 */
export function isCountableClick(headers: Headers): boolean {
  const purpose = `${headers.get("sec-purpose") ?? ""} ${headers.get("purpose") ?? ""} ${headers.get("x-purpose") ?? ""}`.toLowerCase();
  if (/prefetch|preview/.test(purpose)) return false;
  const ua = headers.get("user-agent") ?? "";
  if (!ua || /bot|crawl|spider|slurp|preview|facebookexternalhit|headless/i.test(ua)) return false;
  return true;
}

/**
 * Stores one privacy-preserving click: ids, event type, destination kind and,
 * when the visitor already has the anonymous session cookie, a per-day HMAC
 * dedupe key (D-018). No IP, user agent, referrer or URL is stored.
 */
export async function recordOutboundClick(db: Db, target: OutboundTarget, anonymousSessionId: string | undefined, now = new Date()): Promise<void> {
  await recordClickEvent(
    db,
    {
      type: target.type,
      storeId: target.storeId,
      destinationKind: target.destinationKind,
      ...(target.couponId ? { couponId: target.couponId } : {}),
      ...(target.dealId ? { dealId: target.dealId } : {}),
      ...(target.affiliateLinkId ? { affiliateLinkId: target.affiliateLinkId } : {}),
      ...(anonymousSessionId ? { dedupeKey: clickDedupeKey(anonymousSessionId, now) } : {}),
    },
    now,
  );
}
