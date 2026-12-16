/**
 * Store page SEO, AEO and GEO (§10, §24). Pure and unit-tested.
 * - Canonical: always the clean store URL, so reveal URLs (`?offer=`) and any
 *   other query collapse onto it. Emitted, like JSON-LD, only once the site is
 *   indexable (D-053); until then every page is noindex.
 * - JSON-LD: BreadcrumbList and FAQPage built from the same records and text
 *   that the page shows. No Offer, AggregateRating or Review markup without
 *   real, supported data.
 */
import type { Metadata } from "next";
import type { StorePageView } from "./types";

export function storeCanonicalPath(slug: string): string {
  return `/store/${slug}/`;
}

export function storeTitle(name: string, activeOffers: number, monthYear: string): string {
  return activeOffers > 0 ? `${name} Coupon Codes & Promo Codes (${monthYear})` : `${name} Coupon Codes & Promo Codes`;
}

export function storeMetadata(
  view: Pick<StorePageView, "store" | "stats" | "answer">,
  opts: { monthYear: string; indexable: boolean; siteUrl?: string; defaultOpenGraph: Metadata["openGraph"] },
): Metadata {
  const title = storeTitle(view.store.name, view.stats.active, opts.monthYear);
  const description = view.answer.length > 160 ? `${view.answer.slice(0, 157).replace(/\s+\S*$/, "")}…` : view.answer;
  const canonical = opts.indexable && opts.siteUrl ? `${opts.siteUrl}${storeCanonicalPath(view.store.slug)}` : undefined;
  return {
    title,
    description,
    openGraph: { ...opts.defaultOpenGraph, title, description, ...(canonical ? { url: canonical } : {}) },
    ...(canonical ? { alternates: { canonical } } : {}),
  };
}

export function storeJsonLd(
  view: Pick<StorePageView, "store" | "categories" | "faqs">,
  siteUrl: string,
): object[] {
  const page = `${siteUrl}${storeCanonicalPath(view.store.slug)}`;
  // Same trail as the visible breadcrumbs: the primary category (and its parent) link to their pages (Phase 5).
  const primary = view.categories[0];
  const items = [
    { name: "Home", item: `${siteUrl}/` },
    ...(primary?.parent ? [{ name: primary.parent.name, item: `${siteUrl}/category/${primary.parent.slug}/` }] : []),
    ...(primary ? [{ name: primary.name, item: `${siteUrl}${primary.parent ? `/category/${primary.parent.slug}/${primary.slug}/` : `/category/${primary.slug}/`}` }] : []),
    { name: view.store.name, item: page },
  ];
  return [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: it.item })),
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: view.faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })),
    },
  ];
}
