"use server";

import { ObjectId } from "mongodb";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/features/accounts/form-state";
import { ADMIN_DENIED, adminAction, auditStaffAction, confirmPassword, type AdminContext } from "@/features/admin/guard";
import { CONFLICT_MESSAGE, expectedVersion } from "@/features/admin/catalog/shared";
import { deleteDraftArticle, deleteDraftAuthor, findArticle, findAuthor, saveArticle, saveAuthor } from "@/features/content/repository";
import { findAttachableMedia, stillAttachable } from "@/features/media/repository";
import type { MediaKind } from "@/features/media/limits";
import { col } from "@/lib/db/collections";
import { contentReady, mediaLibraryReady } from "@/lib/auth/readiness";
import { parseArticleForm, parseAuthorForm } from "./form";

/**
 * Article and author Server Actions (Phase 8E, D-081): `content.manage`
 * (editors and up). Each runs the admin guard, validates, writes with an
 * `updatedAt` version check, audits the changed fields and refreshes the
 * public pages. Deleting needs the password again and only works for drafts
 * that were never public.
 */

const NOT_READY: FormState = { status: "error", message: "Articles are not available yet: their database change has not been applied." };
const ARTICLE_FIELDS = ["id", "updated_at", "kind", "title", "slug", "excerpt", "body", "featured", "status", "sources", "featured_media", "seo_title", "seo_description", "seo_noindex"] as const;
const AUTHOR_FIELDS = ["id", "updated_at", "name", "slug", "job_title", "bio", "links", "status", "photo_media", "consent_confirm", "consent_note"] as const;

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};
function echo(fd: FormData, keys: readonly string[], lists: string[] = []): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = Object.fromEntries(keys.map((k) => [k, str(fd, k)]));
  for (const l of lists) out[l] = fd.getAll(l).map(String);
  return out;
}
const fail = (fd: FormData, keys: readonly string[], errors: Record<string, string>, lists?: string[]): FormState => ({ status: "error", fieldErrors: errors, values: echo(fd, keys, lists) });

/** A media-library choice: missing field keeps the current image, empty removes it. */
async function chosenMedia(ctx: AdminContext, fd: FormData, field: string, kind: MediaKind): Promise<{ id?: ObjectId | null; error?: string }> {
  if (!fd.has(field)) return {};
  const value = str(fd, field);
  if (!value) return { id: null };
  if (!(await mediaLibraryReady(ctx.db))) return { error: "The media library is not available yet." };
  const found = await findAttachableMedia(ctx.db, value, kind);
  return found.ok ? { id: found.doc._id } : { error: found.message };
}

function refreshPublic(slugs: string[]) {
  for (const tag of ["articles", "home", ...slugs.map((s) => `article:${s}`)]) updateTag(tag);
}

/* -------------------------------- articles -------------------------------- */

export const saveArticleAction = adminAction({ permission: "content.manage", name: "article.save" }, async (ctx, fd): Promise<FormState> => {
  if (!(await contentReady(ctx.db))) return NOT_READY;
  const id = str(fd, "id");
  const existing = id ? await findArticle(ctx.db, id) : null;
  if (id && !existing) return ADMIN_DENIED;
  const parsed = parseArticleForm(fd);
  const media = await chosenMedia(ctx, fd, "featured_media", "article_image");
  const errors = { ...(parsed.ok ? {} : parsed.errors), ...(media.error ? { featured_media: media.error } : {}) };
  if (!parsed.ok || Object.keys(errors).length) return fail(fd, ARTICLE_FIELDS, errors, ["author_ids"]);
  const v = parsed.value;
  const featuredMediaId = media.id === undefined ? existing?.featuredMediaId : (media.id ?? undefined);
  const result = await saveArticle(
    ctx.db,
    existing,
    expectedVersion(fd),
    {
      kind: v.kind,
      title: v.title,
      slug: v.slug,
      excerpt: v.excerpt,
      body: v.body,
      authorIds: v.authorIds.map((a) => new ObjectId(a)),
      featured: v.featured,
      status: v.status,
      sources: v.sources,
      ...(featuredMediaId ? { featuredMediaId } : {}),
      ...(Object.keys(v.seo).length ? { seo: v.seo } : {}),
    },
    new ObjectId(ctx.viewer.userId),
  );
  if (!result.ok) {
    if ("conflict" in result) return { status: "error", message: CONFLICT_MESSAGE };
    return fail(fd, ARTICLE_FIELDS, result.fieldErrors, ["author_ids"]);
  }
  const doc = result.doc;
  // The image may have been deleted while this form was saved: undo the reference (see deleteMedia).
  if (media.id && !existing?.featuredMediaId?.equals(media.id) && !(await stillAttachable(ctx.db, media.id))) {
    await col(ctx.db, "articles").updateOne({ _id: doc._id, featuredMediaId: media.id }, { $unset: { featuredMediaId: "" } });
    return fail(fd, ARTICLE_FIELDS, { featured_media: "That image was removed from the media library while you were saving. Choose another one." }, ["author_ids"]);
  }
  const action = !existing ? "article.create" : existing.status !== "published" && doc.status === "published" ? "article.publish" : existing.status === "published" && doc.status !== "published" ? "article.unpublish" : "article.update";
  await auditStaffAction(ctx, { action, entity: "article", entityId: doc._id.toHexString(), before: result.audit.before, after: result.audit.after });
  refreshPublic([doc.slug, ...(existing && existing.slug !== doc.slug ? [existing.slug] : [])]);
  redirect(`/admin/articles/${doc._id.toHexString()}/?saved=${existing ? "updated" : "created"}`);
});

export const deleteArticleAction = adminAction({ permission: "content.manage", scope: "admin-sensitive", name: "article.delete" }, async (ctx, fd): Promise<FormState> => {
  if (!(await contentReady(ctx.db))) return NOT_READY;
  const existing = await findArticle(ctx.db, str(fd, "id"));
  const expected = expectedVersion(fd);
  if (!existing || !expected) return ADMIN_DENIED;
  const wrong = await confirmPassword(ctx, fd);
  if (wrong) return { status: "error", fieldErrors: { password: wrong } };
  const res = await deleteDraftArticle(ctx.db, existing, expected);
  if (res === "not_draft") return { status: "error", message: "Only a draft that was never published can be deleted. Archive this article instead." };
  if (res === "conflict") return { status: "error", message: CONFLICT_MESSAGE };
  await auditStaffAction(ctx, { action: "article.delete", entity: "article", entityId: existing._id.toHexString(), before: { title: existing.title, slug: existing.slug, status: existing.status } });
  redirect("/admin/articles/?saved=draft_deleted");
});

/* --------------------------------- authors -------------------------------- */

export const saveAuthorAction = adminAction({ permission: "content.manage", name: "author.save" }, async (ctx, fd): Promise<FormState> => {
  if (!(await contentReady(ctx.db))) return NOT_READY;
  const id = str(fd, "id");
  const existing = id ? await findAuthor(ctx.db, id) : null;
  if (id && !existing) return ADMIN_DENIED;
  const parsed = parseAuthorForm(fd, Boolean(existing?.consent));
  const media = await chosenMedia(ctx, fd, "photo_media", "author_image");
  const errors = { ...(parsed.ok ? {} : parsed.errors), ...(media.error ? { photo_media: media.error } : {}) };
  if (!parsed.ok || Object.keys(errors).length) return fail(fd, AUTHOR_FIELDS, errors);
  const v = parsed.value;
  const actor = new ObjectId(ctx.viewer.userId);
  const now = new Date();
  const photoMediaId = media.id === undefined ? existing?.photoMediaId : (media.id ?? undefined);
  const result = await saveAuthor(
    ctx.db,
    existing,
    expectedVersion(fd),
    {
      name: v.name,
      slug: v.slug,
      bio: v.bio,
      links: v.links,
      status: v.status,
      ...(v.jobTitle ? { jobTitle: v.jobTitle } : {}),
      ...(photoMediaId ? { photoMediaId } : {}),
      ...(v.consentNote ? { consent: { confirmedBy: actor, confirmedAt: now, note: v.consentNote } } : {}),
    },
    actor,
    now,
  );
  if (!result.ok) {
    if ("conflict" in result) return { status: "error", message: CONFLICT_MESSAGE };
    return fail(fd, AUTHOR_FIELDS, result.fieldErrors);
  }
  const doc = result.doc;
  if (media.id && !existing?.photoMediaId?.equals(media.id) && !(await stillAttachable(ctx.db, media.id))) {
    await col(ctx.db, "authors").updateOne({ _id: doc._id, photoMediaId: media.id }, { $unset: { photoMediaId: "" } });
    return fail(fd, AUTHOR_FIELDS, { photo_media: "That image was removed from the media library while you were saving. Choose another one." });
  }
  const action = !existing ? "author.create" : !existing.consent && doc.consent ? "author.consent" : "author.update";
  await auditStaffAction(ctx, { action, entity: "author", entityId: doc._id.toHexString(), before: result.audit.before, after: result.audit.after }, now);
  for (const tag of ["articles", "home", `author:${doc.slug}`, ...(existing && existing.slug !== doc.slug ? [`author:${existing.slug}`] : [])]) updateTag(tag);
  redirect(`/admin/authors/${doc._id.toHexString()}/?saved=${existing ? "updated" : "created"}`);
});

export const deleteAuthorAction = adminAction({ permission: "content.manage", scope: "admin-sensitive", name: "author.delete" }, async (ctx, fd): Promise<FormState> => {
  if (!(await contentReady(ctx.db))) return NOT_READY;
  const existing = await findAuthor(ctx.db, str(fd, "id"));
  const expected = expectedVersion(fd);
  if (!existing || !expected) return ADMIN_DENIED;
  const wrong = await confirmPassword(ctx, fd);
  if (wrong) return { status: "error", fieldErrors: { password: wrong } };
  const res = await deleteDraftAuthor(ctx.db, existing, expected);
  if (res === "not_draft") return { status: "error", message: "Only a draft profile can be deleted. Archive it instead." };
  if (res === "in_use") return { status: "error", message: "This author is on at least one article. Remove them from those articles first." };
  if (res === "conflict") return { status: "error", message: CONFLICT_MESSAGE };
  await auditStaffAction(ctx, { action: "author.delete", entity: "author", entityId: existing._id.toHexString(), before: { name: existing.name, slug: existing.slug, status: existing.status } });
  redirect("/admin/authors/?saved=draft_deleted");
});
