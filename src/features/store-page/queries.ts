import "server-only";
import type { Db } from "mongodb";
import { findPublishedCategoriesForStore, relatedCategoryIds } from "@/features/categories/repository";
import { listActiveOffersForStore, listRecentlyExpiredOffersForStore, type StoreOfferRow } from "@/features/coupons/repository";
import { listActiveDealsForStore } from "@/features/deals/repository";
import { getVerificationRules } from "@/features/settings/repository";
import { findPublishedStoreBySlug, listRelatedPublishedStores } from "@/features/stores/repository";
import { countVotesForCoupons, listTrustedVerificationsForStore } from "@/features/verification/repository";
import { isValidSlug } from "@/lib/text";
import { withLibraryLogos } from "@/features/media/public";
import type { StoreOfferData, StorePageData, VerificationEvent } from "./types";

const iso = (d?: Date) => (d ? d.toISOString() : undefined);
const HISTORY_PER_OFFER = 5;

/**
 * Everything the store page shows, from published records only (§10). Returns
 * null for an unknown or unpublished store. Codes are never loaded here.
 * Query budget: store, categories, offers, expired offers, deals, trusted
 * records, votes, related-category ids, related stores, verification rules.
 */
export async function loadStorePageData(db: Db, slug: string, now = new Date()): Promise<StorePageData | null> {
  if (!isValidSlug(slug)) return null;
  const found = await findPublishedStoreBySlug(db, slug);
  if (!found) return null;
  const [store] = await withLibraryLogos(db, [found]);

  const [categories, offers, expired, deals, records, rules, familyIds] = await Promise.all([
    findPublishedCategoriesForStore(db, store.categoryIds),
    listActiveOffersForStore(db, store._id, { now }),
    listRecentlyExpiredOffersForStore(db, store._id, { now }),
    listActiveDealsForStore(db, store._id, { now }),
    listTrustedVerificationsForStore(db, store._id, 100),
    getVerificationRules(db),
    relatedCategoryIds(db, store.categoryIds),
  ]);
  const [votes, related] = await Promise.all([
    countVotesForCoupons(db, offers.map((o) => o._id)),
    listRelatedPublishedStores(db, store._id, familyIds, 6).then((rows) => withLibraryLogos(db, rows)),
  ]);

  const historyByCoupon = new Map<string, VerificationEvent[]>();
  for (const r of records) {
    const key = r.couponId.toHexString();
    const list = historyByCoupon.get(key) ?? [];
    if (list.length < HISTORY_PER_OFFER) list.push({ at: r.verifiedAt.toISOString(), source: r.source, result: r.result });
    historyByCoupon.set(key, list);
  }

  const toOffer = (o: StoreOfferRow): StoreOfferData => ({
    offerId: o.offerId,
    hasCode: o.hasCode,
    offerType: o.offerType,
    ...(o.discount ? { discount: o.discount } : {}),
    title: o.title,
    ...(o.description ? { description: o.description } : {}),
    ...(o.minSpend ? { minSpend: o.minSpend } : {}),
    ...(o.restrictions ? { restrictions: o.restrictions } : {}),
    ...(o.eligibility ? { eligibility: o.eligibility } : {}),
    ...(o.products ? { products: o.products } : {}),
    appliesTo: o.appliesTo,
    stacking: o.stacking,
    ...(o.startsAt ? { startsAt: iso(o.startsAt) } : {}),
    ...(o.expiresAt ? { expiresAt: iso(o.expiresAt) } : {}),
    featured: o.featured,
    staffPick: o.staffPick,
    verification: {
      status: o.verification.status,
      successCount: o.verification.successCount,
      failureCount: o.verification.failureCount,
      ...(o.verification.lastSuccessAt ? { lastSuccessAt: iso(o.verification.lastSuccessAt) } : {}),
      ...(o.verification.lastFailureAt ? { lastFailureAt: iso(o.verification.lastFailureAt) } : {}),
    },
    votes: votes.get(o._id.toHexString()) ?? { worked: 0, failed: 0 },
    history: historyByCoupon.get(o._id.toHexString()) ?? [],
    createdAt: o.createdAt.toISOString(),
  });

  const offerTitles = new Map(offers.map((o) => [o._id.toHexString(), { offerId: o.offerId, title: o.title }]));
  const policies = store.policies?.verifiedAt ? store.policies : undefined;

  return {
    store: {
      publicId: store.publicId,
      name: store.name,
      slug: store.slug,
      ...(store.domain ? { domain: store.domain } : {}),
      ...(store.logoUrl ? { logoUrl: store.logoUrl } : {}),
      ...(store.description ? { description: store.description } : {}),
      ...(policies?.verifiedAt
        ? {
            policies: {
              ...(policies.shipping ? { shipping: policies.shipping } : {}),
              ...(policies.returns ? { returns: policies.returns } : {}),
              ...(policies.payment ? { payment: policies.payment } : {}),
              verifiedAt: policies.verifiedAt.toISOString(),
            },
          }
        : {}),
      ...(store.stats.ratingCount > 0 && store.stats.ratingAvg !== undefined
        ? { rating: { average: store.stats.ratingAvg, count: store.stats.ratingCount } }
        : {}),
      updatedAt: store.updatedAt.toISOString(),
    },
    categories,
    offers: offers.map(toOffer),
    expired: expired.map((o) => ({ ...toOffer(o), votes: { worked: 0, failed: 0 }, history: [] })),
    deals: deals.map((d) => ({
      dealId: d.publicId,
      title: d.title,
      productName: d.productName,
      ...(d.description ? { description: d.description } : {}),
      ...(d.price ? { price: d.price } : {}),
      ...(d.discountPercent !== undefined ? { discountPercent: d.discountPercent } : {}),
      ...(d.expiresAt ? { expiresAt: d.expiresAt.toISOString() } : {}),
      createdAt: d.createdAt.toISOString(),
    })),
    // Activity lists only records of offers that are still on the page.
    activity: records
      .filter((r) => offerTitles.has(r.couponId.toHexString()))
      .slice(0, 10)
      .map((r) => {
        const o = offerTitles.get(r.couponId.toHexString())!;
        return { at: r.verifiedAt.toISOString(), source: r.source, result: r.result, offerId: o.offerId, offerTitle: o.title };
      }),
    related: related.map((s) => ({
      name: s.name,
      slug: s.slug,
      ...(s.domain ? { domain: s.domain } : {}),
      ...(s.logoUrl ? { logoUrl: s.logoUrl } : {}),
      activeOffers: s.stats.activeCoupons + s.stats.activeDeals,
    })),
    rules,
  };
}
