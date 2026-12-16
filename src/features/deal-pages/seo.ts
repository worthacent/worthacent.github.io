/**
 * Deal, holiday and special discount page SEO, AEO and GEO (Phase 6, §9, §24).
 * Pure and unit-tested. Titles, descriptions and structured data use only
 * stored records and calculated calendar dates: no invented prices, savings,
 * ratings or sale claims.
 *
 * Indexing policy (D-069), applied once the site is indexable (D-053):
 * - Indexable, self-canonical: /deals/ (and ?page=N), /deal/{slug}/ while the
 *   deal is live, /holidays/, /holidays/{slug}/ and the special discount
 *   pages when they list at least one live offer.
 * - noindex, follow: filtered or re-sorted /deals/ views (canonical to
 *   /deals/), ended deals (the page stays reachable for old links), and
 *   holiday or special discount pages with no live offers yet.
 */
import type { DealCardData } from "@/features/home/types";
import { AUDIENCE_PAGES, type Audience } from "@/features/occasions/model";
import { formatMoney } from "@/lib/format";
import { pageSuffix } from "@/features/directory/seo";
import { isFilteredDeals, type DealFilters } from "./filters";
import type { DealPageData, HolidayPageData, HolidaySummary } from "./types";

export const dealPath = (slug: string) => `/deal/${slug}/`;
export const holidayPath = (slug: string) => `/holidays/${slug}/`;
export const audiencePath = (a: Audience) => (a === "student" ? "/student-discounts/" : "/military-discounts/");

function clip(text: string, max = 160): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).replace(/\s+\S*$/, "")}…` : t;
}

/* ---------------------------- Deals directory ---------------------------- */

export function dealsDirectoryTitle(store: { name: string } | null, category: { name: string } | null, page: number): string {
  const base = store ? `${store.name} Deals` : category ? `${category.name} Deals` : "Today's Deals: Latest Shopping Discounts";
  return page > 1 ? `${base}, Page ${page}` : base;
}

export function dealsDirectoryDescription(total: number): string {
  return `Browse ${total} live ${total === 1 ? "deal" : "deals"} on WorthACent. Prices are shown as the merchant listed them, and discounts are calculated from the original and sale prices.`;
}

/** Filtered or re-sorted views are noindex and canonical to /deals/ (or its page when only paged). */
export function dealsCanonical(f: DealFilters): { path: string; noindex: boolean } {
  const variant = isFilteredDeals(f) || f.sort !== "latest";
  return variant ? { path: "/deals/", noindex: true } : { path: `/deals/${pageSuffix(f.page)}`, noindex: false };
}

/* -------------------------------- Deal page ------------------------------- */

export function dealTitle(d: DealPageData): string {
  const price = d.deal.saleMinor !== undefined ? ` for ${formatMoney(d.deal.saleMinor, d.deal.currency)}` : "";
  return clip(`${d.deal.title}${price} at ${d.store.name}`, 70);
}

export function dealDescription(d: DealPageData): string {
  if (d.deal.state === "expired") return clip(`This ${d.store.name} deal has ended. See current deals from ${d.store.name} and similar stores on WorthACent.`);
  if (d.deal.description) return clip(d.deal.description);
  const parts = [`${d.deal.title} at ${d.store.name}.`];
  if (d.deal.saleMinor !== undefined) {
    parts.push(`Listed at ${formatMoney(d.deal.saleMinor, d.deal.currency)}`);
    if (d.deal.originalMinor !== undefined && d.deal.discountPercent !== undefined) {
      parts[parts.length - 1] += `, down from ${formatMoney(d.deal.originalMinor, d.deal.currency)} (${d.deal.discountPercent}% off).`;
    } else parts[parts.length - 1] += ".";
  }
  return clip(parts.join(" "));
}

/**
 * Product + Offer for a LIVE deal with a stored sale price only: price,
 * currency, the deal page URL and, when stored, the end date. No ratings or
 * reviews (none exist yet), and nothing for ended deals.
 */
export function dealProductJsonLd(d: DealPageData, siteUrl: string): object | null {
  if (d.deal.state !== "active" || d.deal.saleMinor === undefined) return null;
  const digits = new Intl.NumberFormat("en-US", { style: "currency", currency: d.deal.currency }).resolvedOptions().maximumFractionDigits ?? 2;
  const amount = (d.deal.saleMinor / 10 ** digits).toFixed(digits);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: d.deal.productName ?? d.deal.title,
    ...(d.deal.images[0] ? { image: d.deal.images.map((i) => i.src) } : {}),
    ...(d.deal.description ? { description: clip(d.deal.description, 300) } : {}),
    offers: {
      "@type": "Offer",
      url: `${siteUrl}${dealPath(d.deal.slug)}`,
      price: amount,
      priceCurrency: d.deal.currency,
      availability: "https://schema.org/InStock",
      ...(d.deal.expiresAt ? { priceValidUntil: d.deal.expiresAt.slice(0, 10) } : {}),
      seller: { "@type": "Organization", name: d.store.name },
    },
  };
}

/** ItemList of the deals shown on THIS page (names and URLs only). */
export function dealItemListJsonLd(name: string, deals: Pick<DealCardData, "title" | "slug">[], siteUrl: string, offset = 0): object {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: deals.length,
    itemListElement: deals.map((d, i) => ({ "@type": "ListItem", position: offset + i + 1, name: d.title, url: `${siteUrl}${dealPath(d.slug)}` })),
  };
}

/* ------------------------------- Holidays -------------------------------- */

/** "Friday, November 27, 2026" from a calculated ISO date. */
export function longDate(isoDate: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(new Date(`${isoDate}T12:00:00Z`));
}

export function holidayTitle(h: HolidaySummary): string {
  const year = h.date ? ` ${h.date.slice(0, 4)}` : "";
  return h.offerCount > 0 ? `${h.name}${year} Coupons & Deals` : `${h.name}${year}: Date & Shopping Guide`;
}

export function holidayDescription(h: HolidaySummary): string {
  const when = h.date ? `${h.name} is on ${longDate(h.observed ?? h.date)}${h.observed ? " (observed)" : ""}.` : `${h.name}: ${h.timing ?? "seasonal"}.`;
  const offers = h.offerCount > 0 ? ` See ${h.offerCount} live ${h.offerCount === 1 ? "offer" : "offers"} our team linked to it.` : " See the date and other upcoming shopping events.";
  return clip(`${when}${offers}`);
}

/** A direct answer for "When is …?" (AEO), from the calculated dates only. */
export function holidayAnswer(p: Pick<HolidayPageData, "holiday" | "dates">): string {
  const h = p.holiday;
  if (!h.date && h.timing) return `${h.name} is ${h.timing.charAt(0).toLowerCase()}${h.timing.slice(1)}`;
  const next = p.dates.find((d) => d.date === h.date) ?? p.dates.find((d) => d.date);
  if (!next?.date) return "";
  const observed = next.observed ? ` The federal holiday is observed on ${longDate(next.observed)}.` : "";
  return `In ${next.year}, ${h.name} falls on ${longDate(next.date)}.${observed}`;
}

/** FAQPage from the calculated dates (this year and next): factual questions only. */
export function holidayFaqJsonLd(p: Pick<HolidayPageData, "holiday" | "dates">): object | null {
  const qa = p.dates.flatMap((d) =>
    d.date
      ? [
          {
            "@type": "Question",
            name: `When is ${p.holiday.name} in ${d.year}?`,
            acceptedAnswer: {
              "@type": "Answer",
              text: `${p.holiday.name} ${d.year} is on ${longDate(d.date)}.${d.observed ? ` The federal holiday is observed on ${longDate(d.observed)}.` : ""}`,
            },
          },
        ]
      : [],
  );
  return qa.length ? { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: qa } : null;
}

/* ------------------------- Special discount pages ------------------------ */

export function audienceTitle(a: Audience): string {
  return `${AUDIENCE_PAGES[a].heading}: Coupons & Deals`;
}

export function audienceDescription(a: Audience, count: number): string {
  const who = AUDIENCE_PAGES[a].who;
  return count > 0
    ? `${count} live ${count === 1 ? "offer" : "offers"} for ${who}, listed by our team from the merchant's own terms. Eligibility is decided by the merchant, so check its terms before you buy.`
    : `Offers for ${who} will be listed here once our team has confirmed them with the merchant.`;
}
