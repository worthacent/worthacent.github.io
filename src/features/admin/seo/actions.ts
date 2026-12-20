"use server";

import { ObjectId } from "mongodb";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import type { FormState } from "@/features/accounts/form-state";
import { ADMIN_DENIED, adminAction, auditStaffAction } from "@/features/admin/guard";
import { CONFLICT_MESSAGE, expectedVersion } from "@/features/admin/catalog/shared";
import { SEO_DESCRIPTION_MAX, SEO_TITLE_MAX } from "@/features/content/limits";
import { findAttachableMedia, stillAttachable } from "@/features/media/repository";
import { findSeoMetadata, isSeoPageKey, saveSeoMetadata } from "@/features/seo/repository";
import { checkInternalTarget } from "@/features/admin/redirects/rules";
import { col } from "@/lib/db/collections";
import { contentReady, mediaLibraryReady } from "@/lib/auth/readiness";

/**
 * SEO settings Server Action (Phase 8E, D-081): `seo.manage` (administrators
 * and super administrators). Before launch the site stays noindex whatever is
 * set here (D-053); canonical URLs are published only once it is indexable.
 */

const FIELDS = ["key", "updated_at", "title", "description", "canonical_path", "social_media", "noindex", "sitemap"] as const;
const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};
const oneLine = (v: string) => v.trim().replace(/\s+/g, " ");

export const saveSeoAction = adminAction({ permission: "seo.manage", name: "seo.update" }, async (ctx, fd): Promise<FormState> => {
  if (!(await contentReady(ctx.db))) return { status: "error", message: "SEO settings are not available yet: their database change has not been applied." };
  const key = str(fd, "key");
  if (!isSeoPageKey(key)) return ADMIN_DENIED;
  const values = Object.fromEntries(FIELDS.map((k) => [k, str(fd, k)]));
  const errors: Record<string, string> = {};
  const title = oneLine(str(fd, "title"));
  const description = oneLine(str(fd, "description"));
  if (title.length > SEO_TITLE_MAX) errors.title = `Use at most ${SEO_TITLE_MAX} characters.`;
  if (description.length > SEO_DESCRIPTION_MAX) errors.description = `Use at most ${SEO_DESCRIPTION_MAX} characters.`;
  const canonical = str(fd, "canonical_path").trim();
  if (canonical) {
    const problem = checkInternalTarget(canonical);
    if (problem) errors.canonical_path = problem;
  }
  let socialId: ObjectId | undefined;
  const social = str(fd, "social_media");
  if (social) {
    if (!(await mediaLibraryReady(ctx.db))) errors.social_media = "The media library is not available yet.";
    else {
      const found = await findAttachableMedia(ctx.db, social, "social");
      if (found.ok) socialId = found.doc._id;
      else errors.social_media = found.message;
    }
  }
  if (Object.keys(errors).length) return { status: "error", fieldErrors: errors, values };
  const existing = await findSeoMetadata(ctx.db, key);
  const result = await saveSeoMetadata(
    ctx.db,
    key,
    existing,
    expectedVersion(fd),
    {
      ...(title ? { title } : {}),
      ...(description ? { description } : {}),
      ...(canonical ? { canonicalPath: canonical } : {}),
      ...(socialId ? { socialImageMediaId: socialId } : {}),
      noindex: str(fd, "noindex") === "true",
      sitemap: str(fd, "sitemap") === "true",
    },
    new ObjectId(ctx.viewer.userId),
  );
  if (!result.ok) return { status: "error", message: CONFLICT_MESSAGE };
  if (socialId && !existing?.socialImageMediaId?.equals(socialId) && !(await stillAttachable(ctx.db, socialId))) {
    await col(ctx.db, "seo_metadata").updateOne({ _id: key, socialImageMediaId: socialId }, { $unset: { socialImageMediaId: "" } });
    return { status: "error", fieldErrors: { social_media: "That image was removed from the media library while you were saving. Choose another one." }, values };
  }
  await auditStaffAction(ctx, { action: "seo.update", entity: "seo_metadata", entityId: key, before: result.before, after: result.after });
  updateTag("seo");
  updateTag(`seo:${key}`);
  redirect(`/admin/seo/${key}/?saved=seo_saved`);
});
