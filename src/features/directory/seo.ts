/**
 * Directory, category and search SEO (Phase 5, §9, §15, §16, §24). Pure and
 * unit-tested.
 *
 * Indexing policy (D-066), applied once the site is indexable (D-053; until
 * then every page is noindex through the root layout):
 * - Indexable, self-canonical: /stores/, /stores/{letter}/, /categories/,
 *   /category/{slug}/, /category/{slug}/{sub}/ and their ?page=N pages.
 * - noindex, follow: /stores/?category= (a filtered view of the directory,
 *   canonical to the category page, which lists the same stores) and every
 *   /search/ URL (internal search results are never indexed).
 * - Unknown query parameters are dropped from canonicals.
 */
import type { Metadata } from "next";
import { letterLabel } from "@/config/navigation";

export function pageSuffix(page: number): string {
  return page > 1 ? `?page=${page}` : "";
}

export function storesDirectoryPath(letter: string | null): string {
  return letter ? `/stores/${letter}/` : "/stores/";
}

export function categoryPath(slug: string, parentSlug?: string | null): string {
  return parentSlug ? `/category/${parentSlug}/${slug}/` : `/category/${slug}/`;
}

export function letterHeading(letter: string): string {
  return letter === "0-9" ? "Stores starting with a number" : `Stores starting with ${letterLabel(letter)}`;
}

export function storesDirectoryTitle(letter: string | null, category: { name: string } | null, page: number): string {
  const base = category
    ? `${category.name} Stores${letter ? ` (${letterLabel(letter)})` : ""}`
    : letter
      ? `${letterHeading(letter)}: Coupons & Promo Codes`
      : "All Stores A–Z: Coupon Codes & Promo Codes";
  return page > 1 ? `${base}, Page ${page}` : base;
}

export function storesDirectoryDescription(letter: string | null, total: number): string {
  const scope = letter ? `${total} ${total === 1 ? "store" : "stores"} ${letter === "0-9" ? "starting with a number" : `starting with ${letterLabel(letter)}`}` : `${total} ${total === 1 ? "store" : "stores"} from A to Z`;
  return `Browse ${scope} on WorthACent. Each store page lists its current coupon codes and deals with their verification history.`;
}

export function categoryTitle(category: { name: string; seoTitle?: string }, page: number): string {
  const base = category.seoTitle ?? `${category.name} Coupons & Promo Codes`;
  return page > 1 ? `${base}, Page ${page}` : base;
}

function clip(text: string, max = 160): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 3).replace(/\s+\S*$/, "")}…` : t;
}

export function categoryDescription(category: { name: string; description?: string; seoDescription?: string }, total: number): string {
  if (category.seoDescription) return clip(category.seoDescription);
  if (category.description) return clip(category.description);
  return `Browse ${total} ${category.name} ${total === 1 ? "store" : "stores"} on WorthACent. Each offer shows when it was last verified, or that it has not been verified.`;
}

export function directoryMetadata(opts: {
  title: string;
  description: string;
  /** Canonical path (with ?page=N when paged), or null when the page has no canonical of its own. */
  canonicalPath: string | null;
  /** noindex, follow (filtered and search pages). Applied only when indexable; before that the root layout's noindex stands. */
  noindex?: boolean;
  indexable: boolean;
  siteUrl?: string;
  defaultOpenGraph: Metadata["openGraph"];
}): Metadata {
  const canonical = opts.indexable && opts.siteUrl && opts.canonicalPath ? `${opts.siteUrl}${opts.canonicalPath}` : undefined;
  return {
    title: opts.title,
    description: opts.description,
    openGraph: { ...opts.defaultOpenGraph, title: opts.title, description: opts.description, ...(canonical ? { url: canonical } : {}) },
    ...(canonical ? { alternates: { canonical } } : {}),
    ...(opts.noindex && opts.indexable ? { robots: { index: false, follow: true } } : {}),
  };
}

export function breadcrumbJsonLd(items: { name: string; path: string }[], siteUrl: string): object {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: `${siteUrl}${it.path}` })),
  };
}

/** ItemList of the stores shown on THIS page (names and URLs only: no offers, ratings or counts). */
export function storeItemListJsonLd(name: string, stores: { name: string; slug: string }[], siteUrl: string, offset = 0): object {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    numberOfItems: stores.length,
    itemListElement: stores.map((s, i) => ({ "@type": "ListItem", position: offset + i + 1, name: s.name, url: `${siteUrl}/store/${s.slug}/` })),
  };
}

/** Reads ?page= strictly: absent → 1; "1".."MAX" → that page; anything else → null (not found). */
export function parsePageParam(raw: string | string[] | undefined, max: number): number | null {
  if (raw === undefined) return 1;
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!/^[1-9]\d{0,5}$/.test(value)) return null;
  const n = Number(value);
  return n <= max ? n : null;
}
