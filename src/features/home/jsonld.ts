import { brandIdentity } from "@/config/brand";

/**
 * Homepage structured data (§24, PHASE3_PROPOSAL §6). Pure.
 * - Organization: name, url, logo, from the shared brand identity (D-056), with
 *   a stable `@id` that other pages reference instead of repeating it. Legal
 *   fields only after O-16; no address, profiles or other invented details.
 * - WebSite (publisher = the Organization), with SearchAction only once /search/ exists.
 * - ItemList only for store cards that LINK to real store pages.
 * - No Product, Offer, Review or AggregateRating on the homepage.
 * Emitted only when the canonical site URL is passed, which happens at launch
 * together with indexing (D-053). Without it nothing is emitted.
 */
export function homeJsonLd(input: {
  siteUrl?: string;
  searchAvailable: boolean;
  linkedStores: { name: string; path: string }[];
}): object[] {
  if (!input.siteUrl) return [];
  const brand = brandIdentity(input.siteUrl);
  const base = brand.url.replace(/\/$/, "");
  const out: object[] = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": brand.organizationId,
      name: brand.name,
      url: brand.url,
      logo: { "@type": "ImageObject", url: brand.logo.url, width: brand.logo.width, height: brand.logo.height },
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "@id": brand.websiteId,
      name: brand.name,
      url: brand.url,
      publisher: { "@id": brand.organizationId },
      ...(input.searchAvailable
        ? { potentialAction: { "@type": "SearchAction", target: `${base}/search/?q={search_term_string}`, "query-input": "required name=search_term_string" } }
        : {}),
    },
  ];
  if (input.linkedStores.length) {
    out.push({
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: "Popular verified stores",
      itemListElement: input.linkedStores.map((s, i) => ({ "@type": "ListItem", position: i + 1, name: s.name, url: `${base}${s.path}` })),
    });
  }
  return out;
}

/** Serializes JSON-LD safely inside a <script> element ("<" escaped). */
export function jsonLdString(data: object): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
