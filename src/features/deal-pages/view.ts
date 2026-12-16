/** Request-time rules for cached deal pages (Phase 6). Pure and client-safe. */
import type { DealPageData } from "./types";

/**
 * Applies the clock at request time: the cached record may be up to five
 * minutes old, so a deal that has ended since becomes "expired" (no Get Deal,
 * no coupon) and ended related deals are dropped.
 */
export function atRequestTime(data: DealPageData, now: Date): DealPageData {
  const ended = (iso?: string) => iso !== undefined && new Date(iso) <= now;
  const expired = data.deal.state === "expired" || ended(data.deal.expiresAt);
  return {
    ...data,
    deal: { ...data.deal, state: expired ? "expired" : "active" },
    coupon: expired ? null : data.coupon,
    relatedDeals: data.relatedDeals.filter((d) => !ended(d.expiresAt)),
  };
}
