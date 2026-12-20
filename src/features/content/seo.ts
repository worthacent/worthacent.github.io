import type { Metadata } from "next";
import type { PublicArticle } from "./public";

/** Article and author metadata and structured data (Phase 8E; validated before launch in Phase 10). */
export function clip(text: string, max = 160): string {
  const t = text.replace(/\s+/g, " ").trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}

export function articleJsonLd(a: PublicArticle, siteUrl: string): object {
  return {
    "@context": "https://schema.org",
    "@type": a.kind === "research" ? "Article" : "BlogPosting",
    headline: a.title,
    description: a.excerpt,
    datePublished: a.publishedAt,
    dateModified: a.contentUpdatedAt,
    mainEntityOfPage: `${siteUrl}/blog/${a.slug}/`,
    author: a.authorsFull.map((p) => ({ "@type": "Person", name: p.name, url: `${siteUrl}/author/${p.slug}/`, ...(p.jobTitle ? { jobTitle: p.jobTitle } : {}) })),
    ...(a.image ? { image: `${siteUrl}${a.image.src}` } : {}),
    publisher: { "@type": "Organization", name: "WorthACent", url: siteUrl },
  };
}

export function contentMetadata(opts: { title: string; description: string; path: string; indexable: boolean; siteUrl?: string; noindex?: boolean; image?: { url: string; width: number; height: number; alt: string }; type?: "article" | "website" | "profile"; defaultOpenGraph: Metadata["openGraph"] }): Metadata {
  const canonical = opts.indexable && opts.siteUrl ? `${opts.siteUrl}${opts.path}` : undefined;
  return {
    title: opts.title,
    description: opts.description,
    openGraph: {
      ...opts.defaultOpenGraph,
      title: opts.title,
      description: opts.description,
      ...(opts.type ? { type: opts.type } : {}),
      ...(canonical ? { url: canonical } : {}),
      ...(opts.image ? { images: [opts.image] } : {}),
    },
    ...(canonical ? { alternates: { canonical } } : {}),
    ...(opts.noindex && opts.indexable ? { robots: { index: false, follow: true } } : {}),
  };
}
