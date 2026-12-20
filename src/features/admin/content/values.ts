import "server-only";
import type { Db } from "mongodb";
import { col } from "@/lib/db/collections";
import type { ArticleDoc, AuthorDoc } from "@/features/content/model";
import type { PublicArticle, PublicAuthor } from "@/features/content/public";
import { adminMediaPath } from "@/features/media/limits";
import { linkText } from "./form";

/** Form values and the staff preview of articles and authors (Phase 8E, D-081). */

type Values = Record<string, string | string[]>;

export function articleValues(a: ArticleDoc, featuredMedia: string): Values {
  return {
    id: a._id.toHexString(),
    updated_at: a.updatedAt.toISOString(),
    kind: a.kind,
    title: a.title,
    slug: a.slug,
    excerpt: a.excerpt,
    body: a.body,
    author_ids: a.authorIds.map((i) => i.toHexString()),
    featured: a.featured ? "true" : "",
    status: a.status,
    sources: linkText(a.sources),
    featured_media: featuredMedia,
    seo_title: a.seo?.title ?? "",
    seo_description: a.seo?.description ?? "",
    seo_noindex: a.seo?.noindex ? "true" : "",
  };
}

export function authorValues(a: AuthorDoc, photoMedia: string): Values {
  return {
    id: a._id.toHexString(),
    updated_at: a.updatedAt.toISOString(),
    name: a.name,
    slug: a.slug,
    job_title: a.jobTitle ?? "",
    bio: a.bio,
    links: linkText(a.links),
    status: a.status,
    photo_media: photoMedia,
  };
}

/** Author options for the article form: every non-archived profile, plus any already on the article. */
export async function authorOptions(db: Db, keep: string[] = []): Promise<{ value: string; label: string; hint?: string }[]> {
  const rows = await col(db, "authors").find({}, { projection: { name: 1, status: 1, jobTitle: 1 } }).sort({ name: 1 }).limit(500).toArray();
  return rows
    .filter((a) => a.status !== "archived" || keep.includes(a._id.toHexString()))
    .map((a) => ({ value: a._id.toHexString(), label: a.name, hint: a.status === "published" ? a.jobTitle : a.status === "draft" ? "Draft profile: publish it before the article" : "Archived profile" }));
}

/** Any article, as the public page would show it, with draft images and authors (staff only). */
export async function articlePreview(db: Db, a: ArticleDoc): Promise<PublicArticle> {
  const [authors, media] = await Promise.all([
    a.authorIds.length ? col(db, "authors").find({ _id: { $in: a.authorIds } }).toArray() : [],
    a.featuredMediaId ? col(db, "media").findOne({ _id: a.featuredMediaId, status: { $in: ["draft", "published"] } }, { projection: { publicId: 1, alt: 1, file: 1 } }) : null,
  ]);
  const byId = new Map(authors.map((x) => [x._id.toHexString(), x]));
  const ordered = a.authorIds.map((i) => byId.get(i.toHexString())).filter((x): x is AuthorDoc => Boolean(x));
  const photos = await col(db, "media")
    .find({ _id: { $in: ordered.flatMap((x) => (x.photoMediaId ? [x.photoMediaId] : [])) }, status: { $in: ["draft", "published"] } }, { projection: { publicId: 1, alt: 1, file: 1 } })
    .toArray();
  const photoById = new Map(photos.map((p) => [p._id.toHexString(), p]));
  const full: PublicAuthor[] = ordered.map((x) => {
    const p = x.photoMediaId ? photoById.get(x.photoMediaId.toHexString()) : undefined;
    return {
      id: x._id.toHexString(),
      slug: x.slug,
      name: x.name,
      ...(x.jobTitle ? { jobTitle: x.jobTitle } : {}),
      bio: x.bio,
      links: x.links,
      ...(p ? { photo: { src: adminMediaPath(p.publicId), alt: p.alt, width: p.file.width, height: p.file.height } } : {}),
    };
  });
  const now = new Date().toISOString();
  return {
    id: a._id.toHexString(),
    slug: a.slug,
    kind: a.kind,
    title: a.title,
    excerpt: a.excerpt,
    publishedAt: a.publishedAt?.toISOString() ?? now,
    contentUpdatedAt: a.contentUpdatedAt.toISOString(),
    featured: a.featured,
    authors: full.map((x) => ({ slug: x.slug, name: x.name })),
    ...(media ? { image: { src: adminMediaPath(media.publicId), alt: media.alt, width: media.file.width, height: media.file.height } } : {}),
    body: a.body,
    sources: a.sources,
    authorsFull: full,
  };
}
