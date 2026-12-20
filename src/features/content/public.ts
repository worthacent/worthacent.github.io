import "server-only";
import type { Db, Filter, ObjectId, Sort } from "mongodb";
import { col } from "@/lib/db/collections";
import { contentReady } from "@/lib/auth/readiness";
import { publishedMedia } from "@/features/media/public";
import type { ArticleDoc, ArticleKind, AuthorDoc } from "./model";

/**
 * Public content reads (Phase 8E, D-081; D-047). An article is public only
 * when it is published AND every author on it has a published profile (a
 * real person with recorded consent). An author page is public only when the
 * author is published and has at least one public article. Until the content
 * collections exist, nothing is public.
 */

export const BLOG_PAGE_SIZE = 12;

export type PublicAuthor = { id: string; slug: string; name: string; jobTitle?: string; bio: string; links: { label: string; url: string }[]; photo?: { src: string; alt: string; width: number; height: number } };
export type PublicArticleCard = {
  id: string;
  slug: string;
  kind: ArticleKind;
  title: string;
  excerpt: string;
  publishedAt: string;
  contentUpdatedAt: string;
  featured: boolean;
  authors: { slug: string; name: string }[];
  image?: { src: string; alt: string; width: number; height: number };
};
export type PublicArticle = PublicArticleCard & { body: string; sources: { label: string; url: string }[]; seo?: ArticleDoc["seo"]; authorsFull: PublicAuthor[] };

const CARD_PROJECTION = { body: 0, sources: 0 } as const;

async function publishedAuthorMap(db: Db, ids: ObjectId[]): Promise<Map<string, AuthorDoc>> {
  if (!ids.length) return new Map();
  const rows = await col(db, "authors").find({ _id: { $in: ids }, status: "published" }).toArray();
  return new Map(rows.map((a) => [a._id.toHexString(), a]));
}

/** Articles whose every author is published, as cards (with published images only). */
async function toCards(db: Db, rows: Omit<ArticleDoc, "body" | "sources">[]): Promise<PublicArticleCard[]> {
  const authors = await publishedAuthorMap(db, [...new Map(rows.flatMap((r) => r.authorIds).map((i) => [i.toHexString(), i])).values()]);
  const visible = rows.filter((r) => r.authorIds.length > 0 && r.authorIds.every((i) => authors.has(i.toHexString())));
  const media = await publishedMedia(db, visible.map((r) => r.featuredMediaId));
  return visible.map((r) => {
    const img = r.featuredMediaId ? media.get(r.featuredMediaId.toHexString()) : undefined;
    return {
      id: r._id.toHexString(),
      slug: r.slug,
      kind: r.kind,
      title: r.title,
      excerpt: r.excerpt,
      publishedAt: r.publishedAt!.toISOString(),
      contentUpdatedAt: r.contentUpdatedAt.toISOString(),
      featured: r.featured,
      authors: r.authorIds.map((i) => authors.get(i.toHexString())!).map((a) => ({ slug: a.slug, name: a.name })),
      ...(img ? { image: img } : {}),
    };
  });
}

/**
 * Published articles, newest first (featured first when `featuredFirst`).
 * Over-fetches a little because articles whose author is not public are
 * dropped after the query.
 */
export async function listPublicArticles(db: Db, opts: { kind?: ArticleKind; authorId?: ObjectId; page?: number; limit?: number; featuredFirst?: boolean } = {}): Promise<{ items: PublicArticleCard[]; total: number }> {
  if (!(await contentReady(db))) return { items: [], total: 0 };
  const filter: Filter<ArticleDoc> = { status: "published" };
  if (opts.kind) filter.kind = opts.kind;
  if (opts.authorId) filter.authorIds = opts.authorId;
  // Only articles whose authors are all published count; the author set is small, so filter in the query.
  const publishedAuthorIds = (await col(db, "authors").find({ status: "published" }, { projection: { _id: 1 } }).limit(5_000).toArray()).map((a) => a._id);
  filter.authorIds = opts.authorId ? { $all: [opts.authorId], $not: { $elemMatch: { $nin: publishedAuthorIds } } } : { $ne: [], $not: { $elemMatch: { $nin: publishedAuthorIds } } };
  const limit = opts.limit ?? BLOG_PAGE_SIZE;
  const page = Math.max(1, opts.page ?? 1);
  const sort: Sort = opts.featuredFirst ? { featured: -1, publishedAt: -1, _id: -1 } : { publishedAt: -1, _id: -1 };
  const [rows, total] = await Promise.all([
    col(db, "articles").find(filter, { projection: CARD_PROJECTION, sort }).skip((page - 1) * limit).limit(limit).toArray(),
    col(db, "articles").countDocuments(filter),
  ]);
  return { items: await toCards(db, rows), total };
}

export async function findPublicArticle(db: Db, slug: string): Promise<PublicArticle | null> {
  if (!(await contentReady(db))) return null;
  const row = await col(db, "articles").findOne({ slug, status: "published" });
  if (!row) return null;
  const [card] = await toCards(db, [row]);
  if (!card) return null;
  const authors = await publishedAuthorMap(db, row.authorIds);
  const authorsFull = await Promise.all(row.authorIds.map((i) => toPublicAuthor(db, authors.get(i.toHexString())!)));
  return { ...card, body: row.body, sources: row.sources, ...(row.seo ? { seo: row.seo } : {}), authorsFull };
}

async function toPublicAuthor(db: Db, a: AuthorDoc): Promise<PublicAuthor> {
  const media = await publishedMedia(db, [a.photoMediaId]);
  const photo = a.photoMediaId ? media.get(a.photoMediaId.toHexString()) : undefined;
  return { id: a._id.toHexString(), slug: a.slug, name: a.name, ...(a.jobTitle ? { jobTitle: a.jobTitle } : {}), bio: a.bio, links: a.links, ...(photo ? { photo } : {}) };
}

/** A published author with at least one public article, and those articles. */
export async function findPublicAuthor(db: Db, slug: string, page = 1): Promise<{ author: PublicAuthor; articles: PublicArticleCard[]; total: number } | null> {
  if (!(await contentReady(db))) return null;
  const a = await col(db, "authors").findOne({ slug, status: "published" });
  if (!a) return null;
  const { items, total } = await listPublicArticles(db, { authorId: a._id, page });
  if (!total) return null;
  return { author: await toPublicAuthor(db, a), articles: items, total };
}
