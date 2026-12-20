import "server-only";
import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { getDb } from "@/lib/db/client";
import { col } from "@/lib/db/collections";
import { contentReady } from "@/lib/auth/readiness";
import { SITE } from "@/config/site";
import { publishedMedia } from "@/features/media/public";
import type { SeoPageKey } from "@/features/content/limits";

/**
 * SEO settings of static and system pages (Phase 8E, D-081; §23 SEO
 * Management), stored in `seo_metadata` and applied on top of each page's
 * generated metadata. Empty fields keep the generated value. Before launch
 * the root layout's noindex stands whatever is set here, and canonical URLs
 * are published only once the site is indexable (D-053).
 */
export type PageSeo = { title?: string; description?: string; canonicalPath?: string; noindex: boolean; image?: { url: string; width: number; height: number; alt: string } };

export async function loadPageSeo(key: SeoPageKey): Promise<PageSeo | null> {
  const db = await getDb();
  if (!(await contentReady(db))) return null;
  const doc = await col(db, "seo_metadata").findOne({ _id: key });
  if (!doc) return null;
  const media = await publishedMedia(db, [doc.socialImageMediaId]);
  const img = doc.socialImageMediaId ? media.get(doc.socialImageMediaId.toHexString()) : undefined;
  return {
    ...(doc.title ? { title: doc.title } : {}),
    ...(doc.description ? { description: doc.description } : {}),
    ...(doc.canonicalPath ? { canonicalPath: doc.canonicalPath } : {}),
    noindex: doc.noindex,
    ...(img ? { image: { url: img.src, width: img.width, height: img.height, alt: img.alt } } : {}),
  };
}

async function cachedPageSeo(key: SeoPageKey): Promise<PageSeo | null> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  cacheTag("seo", `seo:${key}`);
  return loadPageSeo(key);
}

/** The page's settings, or null (no settings, database unavailable, or not set up yet). */
export async function getPageSeo(key: SeoPageKey): Promise<PageSeo | null> {
  await connection();
  try {
    return await cachedPageSeo(key);
  } catch {
    return null;
  }
}

/** Generated metadata with the page's SEO settings applied. */
export function applyPageSeo(meta: Metadata, seo: PageSeo | null, opts: { absoluteTitle?: boolean } = {}): Metadata {
  if (!seo) return meta;
  const out: Metadata = { ...meta };
  if (seo.title) out.title = opts.absoluteTitle ? { absolute: seo.title } : seo.title;
  if (seo.description) out.description = seo.description;
  const og = { ...(meta.openGraph ?? {}) } as NonNullable<Metadata["openGraph"]> & Record<string, unknown>;
  if (seo.title) og.title = seo.title;
  if (seo.description) og.description = seo.description;
  if (seo.image) og.images = [{ url: seo.image.url, width: seo.image.width, height: seo.image.height, alt: seo.image.alt }];
  out.openGraph = og;
  if (SITE.indexable && SITE.url && seo.canonicalPath) out.alternates = { ...(meta.alternates ?? {}), canonical: `${SITE.url}${seo.canonicalPath}` };
  if (SITE.indexable && seo.noindex) out.robots = { index: false, follow: true };
  return out;
}
