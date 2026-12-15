import "server-only";
import type { Db } from "mongodb";
import { findRevealableOffer } from "@/features/coupons/repository";
import { discountHeadline } from "@/features/home/labels";
import { getVerificationRules } from "@/features/settings/repository";
import { findPublishedStoreForOutbound } from "@/features/stores/repository";
import { displayVerificationState } from "@/features/verification/rules";
import { isValidPublicId } from "@/lib/ids";
import { col } from "@/lib/db/collections";
import type { RevealOffer } from "./types";

/**
 * The reveal (`/store/{slug}/?offer={offerId}`, §12): loads ONE offer, with its
 * code, only if the ID is well-formed and the offer is active and belongs to
 * this published store. Not cached, so an expired or withdrawn offer is never
 * revealed. Returns null otherwise (the page then says the offer is unavailable).
 */
export async function loadRevealOffer(db: Db, slug: string, offerId: unknown, now = new Date()): Promise<RevealOffer | null> {
  if (!isValidPublicId(offerId)) return null;
  const storeRow = await col(db, "stores").findOne({ slug, status: "published" }, { projection: { _id: 1 } });
  if (!storeRow) return null;
  const [coupon, store, rules] = await Promise.all([
    findRevealableOffer(db, storeRow._id, offerId, now),
    findPublishedStoreForOutbound(db, { id: storeRow._id }),
    getVerificationRules(db),
  ]);
  if (!coupon || !store) return null;
  return {
    offerId: coupon.offerId,
    title: coupon.title,
    headline: discountHeadline(coupon.offerType, coupon.discount),
    ...(coupon.code ? { code: coupon.code } : {}),
    ...(coupon.description ? { description: coupon.description } : {}),
    ...(coupon.minSpend ? { minSpend: coupon.minSpend } : {}),
    ...(coupon.restrictions ? { restrictions: coupon.restrictions } : {}),
    ...(coupon.eligibility ? { eligibility: coupon.eligibility } : {}),
    ...(coupon.products ? { products: coupon.products } : {}),
    appliesTo: coupon.appliesTo,
    stacking: coupon.stacking,
    ...(coupon.expiresAt ? { expiresAt: coupon.expiresAt.toISOString() } : {}),
    state: displayVerificationState(coupon.verification, coupon.expiresAt, now, rules),
    shopHref: `/out/c/${coupon.offerId}/`,
  };
}
