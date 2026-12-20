import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { getDb } from "@/lib/db/client";
import type { ArticleKind } from "./model";
import { findPublicArticle, findPublicAuthor, listPublicArticles } from "./public";

/**
 * Cached public content (Phase 8E). Called only after `await connection()`.
 * Admin saves call updateTag("articles"), so changes appear at once.
 */
export async function getCachedArticleList(kind: ArticleKind | null, page: number) {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  cacheTag("articles");
  return listPublicArticles(await getDb(), { ...(kind ? { kind } : {}), page });
}

export async function getCachedArticle(slug: string) {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  cacheTag("articles", `article:${slug}`);
  return findPublicArticle(await getDb(), slug);
}

export async function getCachedAuthor(slug: string, page: number) {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  cacheTag("articles", `author:${slug}`);
  return findPublicAuthor(await getDb(), slug, page);
}
