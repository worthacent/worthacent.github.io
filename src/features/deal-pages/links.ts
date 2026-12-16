/**
 * Production links for the deal, holiday and special discount pages
 * (client-safe). Built from the central route config (MASTER_PROMPT §9) and
 * the outbound routes of Phase 4 (D-063).
 */
import { routeHref } from "@/config/navigation";
import type { DealPageLinks } from "@/components/deals/deal-page";
import type { DealsDirectoryLinks } from "@/components/deals/deals-directory";
import type { HolidayLinks } from "@/components/deals/holidays";
import { dealFiltersQuery } from "./filters";

export const productionDealsLinks: DealsDirectoryLinks = {
  view: (f) => `${routeHref("deals")}${dealFiltersQuery(f)}`,
};

/** Show Code opens the store page reveal (`/store/{slug}/?offer=`), like the store page itself (D-063). */
export function productionDealPageLinks(dealPublicId: string, storeSlug: string): DealPageLinks {
  return {
    deals: routeHref("deals"),
    getDeal: `/out/d/${dealPublicId}/`,
    store: (slug) => routeHref("store", { slug }),
    coupon: (offerId) => ({ revealHref: `${routeHref("store", { slug: storeSlug })}?offer=${offerId}`, outHref: `/out/c/${offerId}/` }),
    category: (slug, parentSlug) => (parentSlug ? routeHref("subcategory", { slug: parentSlug, subcategory: slug }) : routeHref("category", { slug })),
    holiday: (slug) => routeHref("holiday", { slug }),
  };
}

export const productionHolidayLinks: HolidayLinks = {
  holidays: routeHref("holidays"),
  holiday: (slug) => routeHref("holiday", { slug }),
  deals: routeHref("deals"),
  stores: routeHref("stores"),
};
