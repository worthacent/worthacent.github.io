"use server";

import { ObjectId } from "mongodb";
import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import type { FormState } from "@/features/accounts/form-state";
import { ADMIN_DENIED, adminAction, auditStaffAction, confirmPassword, type AdminContext } from "@/features/admin/guard";
import { CONFLICT_MESSAGE, expectedVersion } from "@/features/admin/catalog/shared";
import { mediaLibraryReady } from "@/lib/auth/readiness";
import {
  MEDIA_ALT_MAX,
  MEDIA_ATTRIBUTION_MAX,
  MEDIA_FILENAME_MAX,
  MEDIA_KINDS,
  MEDIA_MAX_UPLOAD_BYTES,
  MEDIA_RIGHTS_BASES,
  MEDIA_RIGHTS_NOTE_MAX,
  MEDIA_TITLE_MAX,
  formatBytes,
  type MediaKind,
  type MediaRightsBasis,
} from "@/features/media/limits";
import { cleanFileName, processImage } from "@/features/media/process";
import { createMedia, deleteMedia, findMediaByPublicId, mediaUsage, setMediaStatus, updateMediaDetails, type MediaDetails } from "@/features/media/repository";
import { getMediaStorage } from "@/features/media/storage";

/**
 * Media library Server Actions (Phase 8D, D-080): `content.manage` (editors,
 * administrators, super administrators). Uploads have their own rate limit;
 * deletion needs the password again and only works for unused items.
 */

const NOT_READY: FormState = { status: "error", message: "The media library is not available yet: its database change has not been applied." };

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};
const DETAIL_FIELDS = ["id", "updated_at", "kind", "title", "alt", "attribution", "rights_basis", "rights_note"] as const;
const echo = (fd: FormData) => Object.fromEntries(DETAIL_FIELDS.map((k) => [k, str(fd, k)]));

/** Every public cache that can show an image. */
const PUBLIC_TAGS = ["stores", "deals", "coupons", "home", "directory", "holidays", "categories", "reviews"];

function parseDetails(fd: FormData, requireConfirm: boolean): { ok: true; details: MediaDetails } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const title = str(fd, "title").trim().replace(/\s+/g, " ");
  if (!title || title.length > MEDIA_TITLE_MAX) errors.title = `Enter a name for the image (up to ${MEDIA_TITLE_MAX} characters).`;
  const alt = str(fd, "alt").trim().replace(/\s+/g, " ");
  if (!alt || alt.length > MEDIA_ALT_MAX) errors.alt = `Describe the image for people who cannot see it (up to ${MEDIA_ALT_MAX} characters).`;
  const attribution = str(fd, "attribution").trim().replace(/\s+/g, " ");
  if (attribution.length > MEDIA_ATTRIBUTION_MAX) errors.attribution = `Use at most ${MEDIA_ATTRIBUTION_MAX} characters.`;
  const basis = str(fd, "rights_basis");
  if (!(MEDIA_RIGHTS_BASES as readonly string[]).includes(basis)) errors.rights_basis = "Choose why WorthACent may use this image.";
  const note = str(fd, "rights_note").trim();
  if (note.length > MEDIA_RIGHTS_NOTE_MAX) errors.rights_note = `Use at most ${MEDIA_RIGHTS_NOTE_MAX} characters.`;
  else if (basis && basis !== "own_work" && note.length < 10) {
    errors.rights_note = "Say who gave permission, or which licence or source applies, and where it is recorded.";
  }
  if (requireConfirm && fd.get("rights_confirm") !== "yes") errors.rights_confirm = "Confirm that WorthACent has the right to use this image.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    details: { title, alt, ...(attribution ? { attribution } : {}), rights: { basis: basis as MediaRightsBasis, ...(note ? { note } : {}) } },
  };
}

const upload = adminAction({ permission: "content.manage", scope: "media-upload", name: "media.upload" }, async (ctx: AdminContext, fd: FormData): Promise<FormState> => {
  if (!(await mediaLibraryReady(ctx.db))) return NOT_READY;
  const values = echo(fd);
  const errors: Record<string, string> = {};
  const kind = str(fd, "kind");
  if (!(MEDIA_KINDS as readonly string[]).includes(kind)) errors.kind = "Choose what the image is for.";
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) errors.file = "Choose an image file.";
  else if (file.size > MEDIA_MAX_UPLOAD_BYTES) errors.file = `The file is ${formatBytes(file.size)}. The largest upload is ${formatBytes(MEDIA_MAX_UPLOAD_BYTES)}.`;
  const parsed = parseDetails(fd, true);
  if (!parsed.ok) Object.assign(errors, parsed.errors);
  if (Object.keys(errors).length || !parsed.ok || !(file instanceof File)) return { status: "error", fieldErrors: errors, values };

  const processed = await processImage(Buffer.from(await file.arrayBuffer()), kind as MediaKind);
  if (!processed.ok) return { status: "error", fieldErrors: { file: processed.message }, values };
  const result = await createMedia(ctx.db, getMediaStorage(ctx.db), {
    kind: kind as MediaKind,
    details: parsed.details,
    originalName: cleanFileName(file.name, MEDIA_FILENAME_MAX),
    image: processed.image,
    actorId: new ObjectId(ctx.viewer.userId),
  });
  if (!result.ok) {
    return { status: "error", fieldErrors: { file: `This image is already in the library as “${result.existing.title}” (${result.existing.publicId}).` }, values };
  }
  const d = result.doc;
  await auditStaffAction(ctx, {
    action: "media.upload",
    entity: "media",
    entityId: d.publicId,
    after: { kind: d.kind, title: d.title, rightsBasis: d.rights.basis, bytes: d.file.bytes, width: d.file.width, height: d.file.height },
  });
  redirect(`/admin/media/${d.publicId}/?saved=uploaded`);
});

const save = adminAction({ permission: "content.manage", name: "media.save" }, async (ctx: AdminContext, fd: FormData): Promise<FormState> => {
  if (!(await mediaLibraryReady(ctx.db))) return NOT_READY;
  const existing = await findMediaByPublicId(ctx.db, str(fd, "id"));
  if (!existing) return ADMIN_DENIED;
  const values = echo(fd);
  const rightsChanged = str(fd, "rights_basis") !== existing.rights.basis || str(fd, "rights_note").trim() !== (existing.rights.note ?? "");
  const parsed = parseDetails(fd, rightsChanged);
  if (!parsed.ok) return { status: "error", fieldErrors: parsed.errors, values };
  const result = await updateMediaDetails(ctx.db, existing, expectedVersion(fd), parsed.details, new ObjectId(ctx.viewer.userId));
  if (!result.ok) return { status: "error", message: CONFLICT_MESSAGE, values };
  if (Object.keys(result.after).length) {
    await auditStaffAction(ctx, { action: "media.update", entity: "media", entityId: existing.publicId, before: result.before, after: result.after });
    if (existing.status === "published") for (const tag of PUBLIC_TAGS) updateTag(tag);
  }
  redirect(`/admin/media/${existing.publicId}/?saved=updated`);
});

const STATUS_CHANGES = {
  publish: { to: "published", action: "media.publish", saved: "published" },
  unpublish: { to: "draft", action: "media.unpublish", saved: "unpublished" },
  archive: { to: "archived", action: "media.archive", saved: "archived" },
  restore: { to: "draft", action: "media.restore", saved: "restored" },
} as const;

const status = adminAction({ permission: "content.manage", name: "media.status" }, async (ctx: AdminContext, fd: FormData): Promise<FormState> => {
  if (!(await mediaLibraryReady(ctx.db))) return NOT_READY;
  const existing = await findMediaByPublicId(ctx.db, str(fd, "id"));
  if (!existing) return ADMIN_DENIED;
  const change = STATUS_CHANGES[str(fd, "decision") as keyof typeof STATUS_CHANGES];
  if (!change) return ADMIN_DENIED;
  const allowedFrom: Record<keyof typeof STATUS_CHANGES, string[]> = { publish: ["draft"], unpublish: ["published"], archive: ["draft", "published"], restore: ["archived"] };
  if (!allowedFrom[str(fd, "decision") as keyof typeof STATUS_CHANGES].includes(existing.status)) return { status: "error", message: CONFLICT_MESSAGE };
  if (change.to === "archived") {
    const uses = await mediaUsage(ctx.db, existing._id);
    if (uses.length) return { status: "error", message: `This image is used by ${uses.length === 1 ? "1 record" : `${uses.length} records`}. Remove it from them before archiving.` };
  }
  const result = await setMediaStatus(ctx.db, existing, expectedVersion(fd), change.to, new ObjectId(ctx.viewer.userId));
  if (!result.ok) return { status: "error", message: CONFLICT_MESSAGE };
  await auditStaffAction(ctx, { action: change.action, entity: "media", entityId: existing.publicId, before: result.before, after: result.after });
  for (const tag of PUBLIC_TAGS) updateTag(tag);
  redirect(`/admin/media/${existing.publicId}/?saved=${change.saved}`);
});

const remove = adminAction({ permission: "content.manage", scope: "admin-sensitive", name: "media.delete" }, async (ctx: AdminContext, fd: FormData): Promise<FormState> => {
  if (!(await mediaLibraryReady(ctx.db))) return NOT_READY;
  const existing = await findMediaByPublicId(ctx.db, str(fd, "id"));
  if (!existing) return ADMIN_DENIED;
  const passwordError = await confirmPassword(ctx, fd);
  if (passwordError) return { status: "error", fieldErrors: { password: passwordError } };
  const result = await deleteMedia(ctx.db, getMediaStorage(ctx.db), existing, expectedVersion(fd));
  if (!result.ok) {
    if (result.reason === "in_use") return { status: "error", message: `This image is used by ${result.uses.length === 1 ? "1 record" : `${result.uses.length} records`}, so it cannot be deleted.` };
    return { status: "error", message: CONFLICT_MESSAGE };
  }
  await auditStaffAction(ctx, { action: "media.delete", entity: "media", entityId: existing.publicId, before: { kind: existing.kind, title: existing.title, status: existing.status } });
  if (existing.status === "published") for (const tag of PUBLIC_TAGS) updateTag(tag);
  redirect("/admin/media/?saved=deleted");
});

export async function uploadMediaAction(prev: FormState, fd: FormData): Promise<FormState> {
  return upload(prev, fd);
}
export async function saveMediaAction(prev: FormState, fd: FormData): Promise<FormState> {
  return save(prev, fd);
}
export async function setMediaStatusAction(prev: FormState, fd: FormData): Promise<FormState> {
  return status(prev, fd);
}
export async function deleteMediaAction(prev: FormState, fd: FormData): Promise<FormState> {
  return remove(prev, fd);
}
