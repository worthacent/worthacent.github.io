import "server-only";
import { ObjectId, type Db, type Filter } from "mongodb";
import { col } from "@/lib/db/collections";
import { isDuplicateKeyError } from "@/lib/db/model-helpers";
import { escapeRegex } from "@/lib/text";
import { recordMove } from "@/features/redirects/repository";
import { diff } from "@/features/admin/catalog/shared";
import { articleDocSchema, authorDocSchema, type ArticleDoc, type AuthorDoc, type ContentStatus } from "./model";

/**
 * Articles and authors (Phase 8E, D-081). Saves are conditional on the version
 * the editor loaded; a published page whose slug changes leaves a 301
 * redirect. Published records are archived, not deleted; only drafts that
 * were never published can be deleted.
 */

export const CONTENT_PAGE_SIZE = 50;
export const articlePath = (slug: string) => `/blog/${slug}/`;
export const authorPath = (slug: string) => `/author/${slug}/`;

export type SaveResult<T> =
  | { ok: true; doc: T; audit: { before: Record<string, unknown>; after: Record<string, unknown>; changed: string[] } }
  | { ok: false; conflict: true }
  | { ok: false; fieldErrors: Record<string, string> };

/* --------------------------------- authors -------------------------------- */

export type AuthorInput = Pick<AuthorDoc, "name" | "slug" | "bio" | "links" | "status"> & {
  jobTitle?: string;
  photoMediaId?: ObjectId;
  /** Set when consent is recorded in this save. Recorded consent is never removed. */
  consent?: AuthorDoc["consent"];
};
const AUTHOR_KEYS = ["name", "slug", "jobTitle", "bio", "photoMediaId", "links", "status", "consent"] as const;

export async function saveAuthor(db: Db, existing: AuthorDoc | null, expected: Date | null, input: AuthorInput, actor: ObjectId, now = new Date()): Promise<SaveResult<AuthorDoc>> {
  const consent = existing?.consent ?? input.consent;
  if (input.status === "published" && !consent) return { ok: false, fieldErrors: { consent_confirm: "Record the person's consent before publishing their profile." } };
  if (existing && existing.status === "published" && input.status !== "published") {
    const live = await col(db, "articles").countDocuments({ authorIds: existing._id, status: "published" }, { limit: 1 });
    if (live) return { ok: false, fieldErrors: { status: "This author has published articles. Unpublish or reassign those articles first." } };
  }
  const base = {
    name: input.name,
    slug: input.slug,
    bio: input.bio,
    links: input.links,
    status: input.status,
    ...(input.jobTitle ? { jobTitle: input.jobTitle } : {}),
    ...(input.photoMediaId ? { photoMediaId: input.photoMediaId } : {}),
    ...(consent ? { consent } : {}),
  };
  try {
    if (!existing) {
      const doc = authorDocSchema.parse({ _id: new ObjectId(), ...base, createdBy: actor, createdAt: now, updatedAt: now });
      await col(db, "authors").insertOne(doc);
      return { ok: true, doc, audit: diff(null, doc, AUTHOR_KEYS) };
    }
    if (!expected) return { ok: false, conflict: true };
    const doc = authorDocSchema.parse({ _id: existing._id, ...base, createdBy: existing.createdBy, createdAt: existing.createdAt, updatedAt: now });
    const res = await col(db, "authors").replaceOne({ _id: existing._id, updatedAt: expected }, doc);
    if (res.matchedCount !== 1) return { ok: false, conflict: true };
    if (existing.status === "published" && existing.slug !== doc.slug) await recordMove(db, authorPath(existing.slug), authorPath(doc.slug), now);
    return { ok: true, doc, audit: diff(existing, doc, AUTHOR_KEYS) };
  } catch (err) {
    if (isDuplicateKeyError(err)) return { ok: false, fieldErrors: { slug: "This address is already used by another author." } };
    throw err;
  }
}

export async function listAuthors(db: Db, opts: { q?: string; status?: string; page?: number } = {}) {
  const filter: Filter<AuthorDoc> = {};
  if (opts.status && ["draft", "published", "archived"].includes(opts.status)) filter.status = opts.status as ContentStatus;
  if (opts.q) filter.$or = [{ name: { $regex: escapeRegex(opts.q), $options: "i" } }, { slug: { $regex: escapeRegex(opts.q.toLowerCase()) } }];
  const page = Math.max(1, opts.page ?? 1);
  const [rows, total] = await Promise.all([
    col(db, "authors").find(filter).sort({ name: 1 }).skip((page - 1) * CONTENT_PAGE_SIZE).limit(CONTENT_PAGE_SIZE).toArray(),
    col(db, "authors").countDocuments(filter),
  ]);
  return { rows, total, page, pages: Math.max(1, Math.ceil(total / CONTENT_PAGE_SIZE)) };
}

export async function findAuthor(db: Db, id: string): Promise<AuthorDoc | null> {
  return ObjectId.isValid(id) && id.length === 24 ? col(db, "authors").findOne({ _id: new ObjectId(id) }) : null;
}

/** A never-published draft profile without articles can be deleted. */
export async function deleteDraftAuthor(db: Db, existing: AuthorDoc, expected: Date): Promise<"deleted" | "conflict" | "not_draft" | "in_use"> {
  if (existing.status !== "draft") return "not_draft";
  if (await col(db, "articles").countDocuments({ authorIds: existing._id }, { limit: 1 })) return "in_use";
  const res = await col(db, "authors").deleteOne({ _id: existing._id, updatedAt: expected, status: "draft" });
  return res.deletedCount === 1 ? "deleted" : "conflict";
}

/* -------------------------------- articles -------------------------------- */

export type ArticleInput = Pick<ArticleDoc, "kind" | "title" | "slug" | "excerpt" | "body" | "authorIds" | "featured" | "status" | "sources"> & {
  featuredMediaId?: ObjectId;
  seo?: ArticleDoc["seo"];
};
const ARTICLE_KEYS = ["kind", "title", "slug", "excerpt", "body", "authorIds", "featuredMediaId", "featured", "status", "publishedAt", "sources", "seo"] as const;
const CONTENT_KEYS = ["title", "excerpt", "body", "sources"] as const;

export async function saveArticle(db: Db, existing: ArticleDoc | null, expected: Date | null, input: ArticleInput, actor: ObjectId, now = new Date()): Promise<SaveResult<ArticleDoc>> {
  if (input.status === "published") {
    const errors: Record<string, string> = {};
    if (!input.authorIds.length) errors.author_ids = "Choose at least one author before publishing.";
    else {
      const published = await col(db, "authors").countDocuments({ _id: { $in: input.authorIds }, status: "published" });
      if (published !== input.authorIds.length) errors.author_ids = "Every author must have a published profile (with recorded consent) before the article is published.";
    }
    if (!input.excerpt) errors.excerpt = "Write a short summary before publishing.";
    if (Object.keys(errors).length) return { ok: false, fieldErrors: errors };
  } else if (input.authorIds.length) {
    const found = await col(db, "authors").countDocuments({ _id: { $in: input.authorIds } });
    if (found !== input.authorIds.length) return { ok: false, fieldErrors: { author_ids: "An author was not found. Reload the page." } };
  }
  const contentChanged = !existing || CONTENT_KEYS.some((k) => JSON.stringify(existing[k]) !== JSON.stringify(input[k]));
  const publishedAt = existing?.publishedAt ?? (input.status === "published" ? now : undefined);
  const base = {
    kind: input.kind,
    title: input.title,
    slug: input.slug,
    excerpt: input.excerpt,
    body: input.body,
    authorIds: input.authorIds,
    featured: input.featured,
    status: input.status,
    sources: input.sources,
    ...(input.featuredMediaId ? { featuredMediaId: input.featuredMediaId } : {}),
    ...(input.seo && Object.keys(input.seo).length ? { seo: input.seo } : {}),
    ...(publishedAt ? { publishedAt } : {}),
    contentUpdatedAt: contentChanged ? now : existing!.contentUpdatedAt,
  };
  try {
    if (!existing) {
      const doc = articleDocSchema.parse({ _id: new ObjectId(), ...base, createdBy: actor, createdAt: now, updatedAt: now });
      await col(db, "articles").insertOne(doc);
      return { ok: true, doc, audit: diff(null, doc, ARTICLE_KEYS) };
    }
    if (!expected) return { ok: false, conflict: true };
    const doc = articleDocSchema.parse({ _id: existing._id, ...base, createdBy: existing.createdBy, createdAt: existing.createdAt, updatedAt: now });
    const res = await col(db, "articles").replaceOne({ _id: existing._id, updatedAt: expected }, doc);
    if (res.matchedCount !== 1) return { ok: false, conflict: true };
    if (existing.status === "published" && existing.slug !== doc.slug) await recordMove(db, articlePath(existing.slug), articlePath(doc.slug), now);
    return { ok: true, doc, audit: diff(existing, doc, ARTICLE_KEYS) };
  } catch (err) {
    if (isDuplicateKeyError(err)) return { ok: false, fieldErrors: { slug: "This address is already used by another article." } };
    throw err;
  }
}

export async function listArticles(db: Db, opts: { q?: string; status?: string; kind?: string; author?: string; page?: number } = {}) {
  const filter: Filter<ArticleDoc> = {};
  if (opts.status && ["draft", "published", "archived"].includes(opts.status)) filter.status = opts.status as ContentStatus;
  if (opts.kind === "guide" || opts.kind === "research") filter.kind = opts.kind;
  if (opts.author && ObjectId.isValid(opts.author) && opts.author.length === 24) filter.authorIds = new ObjectId(opts.author);
  if (opts.q) filter.$or = [{ title: { $regex: escapeRegex(opts.q), $options: "i" } }, { slug: { $regex: escapeRegex(opts.q.toLowerCase()) } }];
  const page = Math.max(1, opts.page ?? 1);
  const [rows, total] = await Promise.all([
    col(db, "articles").find(filter, { projection: { body: 0 } }).sort({ updatedAt: -1 }).skip((page - 1) * CONTENT_PAGE_SIZE).limit(CONTENT_PAGE_SIZE).toArray(),
    col(db, "articles").countDocuments(filter),
  ]);
  return { rows, total, page, pages: Math.max(1, Math.ceil(total / CONTENT_PAGE_SIZE)) };
}

export async function findArticle(db: Db, id: string): Promise<ArticleDoc | null> {
  return ObjectId.isValid(id) && id.length === 24 ? col(db, "articles").findOne({ _id: new ObjectId(id) }) : null;
}

export async function deleteDraftArticle(db: Db, existing: ArticleDoc, expected: Date): Promise<"deleted" | "conflict" | "not_draft"> {
  if (existing.status !== "draft" || existing.publishedAt) return "not_draft";
  const res = await col(db, "articles").deleteOne({ _id: existing._id, updatedAt: expected, status: "draft", publishedAt: { $exists: false } });
  return res.deletedCount === 1 ? "deleted" : "conflict";
}
