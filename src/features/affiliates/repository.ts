import "server-only";
import type { Db, ObjectId } from "mongodb";
import { col } from "@/lib/db/collections";
import type { AffiliateLinkDoc } from "@/features/affiliates/model";

/**
 * An active affiliate link by id, only if it belongs to the expected store and
 * offer. A store-level link (no coupon or deal) never resolves for a different
 * store, and an offer-level link never resolves for another offer.
 * No affiliate links exist until the owner approves networks (O-9); with none,
 * outbound redirects use the merchant destinations.
 */
export async function findUsableAffiliateLink(
  db: Db,
  id: ObjectId | undefined,
  scope: { storeId: ObjectId; couponId?: ObjectId; dealId?: ObjectId },
): Promise<Pick<AffiliateLinkDoc, "_id" | "url"> | null> {
  if (!id) return null;
  const link = await col(db, "affiliate_links").findOne({ _id: id, active: true }, { projection: { storeId: 1, couponId: 1, dealId: 1, url: 1 } });
  if (!link || !link.storeId.equals(scope.storeId)) return null;
  const sameOffer = (a?: ObjectId, b?: ObjectId) => (a === undefined ? true : b !== undefined && a.equals(b));
  if (!sameOffer(link.couponId, scope.couponId) || !sameOffer(link.dealId, scope.dealId)) return null;
  return { _id: link._id, url: link.url };
}
