import "server-only";
import { randomBytes } from "node:crypto";
import { ObjectId, type Db, type Filter } from "mongodb";
import { col } from "@/lib/db/collections";
import { generatePublicId } from "@/lib/ids";
import { escapeRegex } from "@/lib/text";
import { MEDIA_ATTACHABLE_STATUSES, type MediaDoc } from "./model";
import type { MediaKind, MediaRightsBasis, MediaStatus } from "./limits";
import type { ProcessedImage } from "./process";
import { variantKey, type MediaStorage } from "./storage";

/**
 * Media library data access (Phase 8D, D-080). Every change is conditional on
 * the version the staff member saw (`updatedAt`), like the catalog (D-078).
 */

export type MediaDetails = {
  title: string;
  alt: string;
  attribution?: string;
  rights: { basis: MediaRightsBasis; note?: string };
};

export type CreateMediaResult = { ok: true; doc: MediaDoc } | { ok: false; reason: "duplicate"; existing: { publicId: string; title: string } };

export async function createMedia(
  db: Db,
  storage: MediaStorage,
  input: { kind: MediaKind; details: MediaDetails; originalName: string; image: ProcessedImage; actorId: ObjectId },
  now = new Date(),
): Promise<CreateMediaResult> {
  const dup = await col(db, "media").findOne({ contentHash: input.image.contentHash, status: { $ne: "deleting" } }, { projection: { publicId: 1, title: 1 } });
  if (dup) return { ok: false, reason: "duplicate", existing: { publicId: dup.publicId, title: dup.title } };

  const key = randomBytes(16).toString("hex");
  await storage.put(variantKey(key, "full"), input.image.full.data, "image/webp");
  await storage.put(variantKey(key, "thumb"), input.image.thumb.data, "image/webp");
  const doc: MediaDoc = {
    _id: new ObjectId(),
    publicId: generatePublicId(),
    kind: input.kind,
    status: "draft",
    title: input.details.title,
    alt: input.details.alt,
    ...(input.details.attribution ? { attribution: input.details.attribution } : {}),
    rights: { basis: input.details.rights.basis, ...(input.details.rights.note ? { note: input.details.rights.note } : {}), confirmedBy: input.actorId, confirmedAt: now },
    original: { name: input.originalName, ...input.image.original },
    file: input.image.full.info,
    thumb: input.image.thumb.info,
    storage: { provider: storage.provider, key },
    contentHash: input.image.contentHash,
    uploadedBy: input.actorId,
    createdAt: now,
    updatedAt: now,
  };
  try {
    await col(db, "media").insertOne(doc);
  } catch (err) {
    // No document, no files: remove what was stored.
    await removeFiles(storage, key);
    throw err;
  }
  return { ok: true, doc };
}

async function removeFiles(storage: MediaStorage, key: string): Promise<void> {
  await storage.remove(variantKey(key, "full"));
  await storage.remove(variantKey(key, "thumb"));
}

export async function findMediaByPublicId(db: Db, publicId: string): Promise<MediaDoc | null> {
  if (!/^[0-9A-Za-z]{12}$/.test(publicId)) return null;
  return col(db, "media").findOne({ publicId, status: { $ne: "deleting" } });
}

export type MediaListFilters = { q?: string; kind?: string; status?: string; page: number };
export const MEDIA_PAGE_SIZE = 48;

export async function listMedia(db: Db, f: MediaListFilters): Promise<{ rows: MediaDoc[]; total: number }> {
  const filter: Filter<MediaDoc> = { status: { $ne: "deleting" } };
  if (f.kind) filter.kind = f.kind as MediaKind;
  if (f.status) filter.status = f.status as MediaStatus;
  const q = f.q?.trim();
  if (q) {
    const rx = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ title: rx }, { alt: rx }, { attribution: rx }, { "original.name": rx }, { publicId: q }];
  }
  const [rows, total] = await Promise.all([
    col(db, "media").find(filter).sort({ createdAt: -1, _id: -1 }).skip((f.page - 1) * MEDIA_PAGE_SIZE).limit(MEDIA_PAGE_SIZE).toArray(),
    col(db, "media").countDocuments(filter),
  ]);
  return { rows, total };
}

/** Items that can be chosen in a form for this purpose (newest first). */
export async function listAttachableMedia(db: Db, kind: MediaKind, limit = 200): Promise<MediaDoc[]> {
  return col(db, "media")
    .find({ kind, status: { $in: [...MEDIA_ATTACHABLE_STATUSES] } })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .toArray();
}

export type MediaUse = { where: "store" | "deal" | "review" | "verification" | "homepage" | "article" | "author" | "seo"; label: string; href?: string };

/** Every record that points at this item. An item with any use cannot be deleted. */
export async function mediaUsage(db: Db, mediaId: ObjectId): Promise<MediaUse[]> {
  const [stores, deals, reviews, verifications, settings, articles, authors, seo] = await Promise.all([
    col(db, "stores").find({ logoMediaId: mediaId }, { projection: { name: 1, publicId: 1 } }).limit(100).toArray(),
    col(db, "deals").find({ "images.mediaId": mediaId }, { projection: { title: 1, publicId: 1 } }).limit(100).toArray(),
    col(db, "reviews").find({ evidenceMediaId: mediaId }, { projection: { title: 1 } }).limit(100).toArray(),
    col(db, "coupon_verifications").find({ evidenceMediaId: mediaId }, { projection: { _id: 1 } }).limit(100).toArray(),
    col(db, "settings").find({ "value.banner.mediaId": mediaId }, { projection: { _id: 1 } }).limit(10).toArray(),
    // Phase 8E (D-081). Reading a collection that does not exist yet returns nothing.
    col(db, "articles").find({ featuredMediaId: mediaId }, { projection: { title: 1 } }).limit(100).toArray(),
    col(db, "authors").find({ photoMediaId: mediaId }, { projection: { name: 1 } }).limit(100).toArray(),
    col(db, "seo_metadata").find({ socialImageMediaId: mediaId }, { projection: { _id: 1 } }).limit(20).toArray(),
  ]);
  return [
    ...stores.map((s) => ({ where: "store" as const, label: `Logo of ${s.name}`, href: `/admin/stores/${s.publicId}/` })),
    ...deals.map((d) => ({ where: "deal" as const, label: `Image of deal “${d.title}”`, href: `/admin/deals/${d.publicId}/` })),
    ...reviews.map((r) => ({ where: "review" as const, label: `Evidence on review “${r.title}”`, href: `/admin/reviews/${r._id.toHexString()}/` })),
    ...verifications.map((v) => ({ where: "verification" as const, label: `Evidence on verification ${v._id.toHexString().slice(-6)}` })),
    ...settings.map(() => ({ where: "homepage" as const, label: "Homepage banner", href: "/admin/homepage/" })),
    ...articles.map((a) => ({ where: "article" as const, label: `Featured image of “${a.title}”`, href: `/admin/articles/${a._id.toHexString()}/` })),
    ...authors.map((a) => ({ where: "author" as const, label: `Photo of ${a.name}`, href: `/admin/authors/${a._id.toHexString()}/` })),
    ...seo.map((x) => ({ where: "seo" as const, label: `Sharing image of the ${x._id} page`, href: `/admin/seo/${x._id}/` })),
  ];
}

export type MediaSaveResult = { ok: true; doc: MediaDoc; before: Record<string, unknown>; after: Record<string, unknown> } | { ok: false };

function changed(before: Record<string, unknown>, after: Record<string, unknown>) {
  const b: Record<string, unknown> = {};
  const a: Record<string, unknown> = {};
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (JSON.stringify(before[k] ?? null) !== JSON.stringify(after[k] ?? null)) {
      b[k] = before[k] ?? null;
      a[k] = after[k] ?? null;
    }
  }
  return { before: b, after: a };
}

export async function updateMediaDetails(db: Db, existing: MediaDoc, expected: Date | null, details: MediaDetails, actorId: ObjectId, now = new Date()): Promise<MediaSaveResult> {
  if (!expected || existing.status === "deleting") return { ok: false };
  const rightsChanged = existing.rights.basis !== details.rights.basis || (existing.rights.note ?? "") !== (details.rights.note ?? "");
  const rights = rightsChanged
    ? { basis: details.rights.basis, ...(details.rights.note ? { note: details.rights.note } : {}), confirmedBy: actorId, confirmedAt: now }
    : existing.rights;
  const set: Partial<MediaDoc> = { title: details.title, alt: details.alt, rights, updatedAt: now };
  const update = details.attribution ? { $set: { ...set, attribution: details.attribution } } : { $set: set, $unset: { attribution: "" as const } };
  const doc = await col(db, "media").findOneAndUpdate({ _id: existing._id, updatedAt: expected, status: { $ne: "deleting" } }, update, { returnDocument: "after" });
  if (!doc) return { ok: false };
  const view = (d: MediaDoc) => ({ title: d.title, alt: d.alt, attribution: d.attribution, rightsBasis: d.rights.basis, rightsNote: d.rights.note });
  return { ok: true, doc, ...changed(view(existing), view(doc)) };
}

export async function setMediaStatus(db: Db, existing: MediaDoc, expected: Date | null, status: MediaStatus, actorId: ObjectId, now = new Date()): Promise<MediaSaveResult> {
  if (!expected || existing.status === "deleting" || existing.status === status) return { ok: false };
  const set: Partial<MediaDoc> = { status, updatedAt: now, ...(status === "published" ? { publishedAt: now, publishedBy: actorId } : {}) };
  const doc = await col(db, "media").findOneAndUpdate({ _id: existing._id, updatedAt: expected, status: existing.status }, { $set: set }, { returnDocument: "after" });
  if (!doc) return { ok: false };
  return { ok: true, doc, before: { status: existing.status }, after: { status } };
}

export type DeleteMediaResult = { ok: true } | { ok: false; reason: "conflict" } | { ok: false; reason: "in_use"; uses: MediaUse[] };

/**
 * Deletes an unused item and its files. The item is marked "deleting" first,
 * so no form can attach it any more; only then are its uses counted. A form
 * that attached it just before re-checks the item after saving and undoes the
 * attachment (`stillAttachable`), so a deleted image is never left referenced.
 */
export async function deleteMedia(db: Db, storage: MediaStorage, existing: MediaDoc, expected: Date | null): Promise<DeleteMediaResult> {
  if (!expected || existing.status === "deleting") return { ok: false, reason: "conflict" };
  const marked = await col(db, "media").updateOne({ _id: existing._id, updatedAt: expected, status: existing.status }, { $set: { status: "deleting" } });
  if (marked.modifiedCount !== 1) return { ok: false, reason: "conflict" };
  const uses = await mediaUsage(db, existing._id);
  if (uses.length) {
    await col(db, "media").updateOne({ _id: existing._id, status: "deleting" }, { $set: { status: existing.status } });
    return { ok: false, reason: "in_use", uses };
  }
  await removeFiles(storage, existing.storage.key);
  await col(db, "media").deleteOne({ _id: existing._id, status: "deleting" });
  return { ok: true };
}

export type AttachResult = { ok: true; doc: MediaDoc } | { ok: false; message: string };

/** A media item chosen in a form: it must exist, have this purpose, and not be archived or being deleted. */
export async function findAttachableMedia(db: Db, publicId: string, kind: MediaKind): Promise<AttachResult> {
  const doc = await findMediaByPublicId(db, publicId);
  if (!doc) return { ok: false, message: "That image is no longer in the media library." };
  if (doc.kind !== kind) return { ok: false, message: "That image was uploaded for a different purpose." };
  if (!(MEDIA_ATTACHABLE_STATUSES as readonly string[]).includes(doc.status)) return { ok: false, message: "That image is archived. Restore it in the media library first." };
  return { ok: true, doc };
}

/** Re-check after saving a reference (see `deleteMedia`). */
export async function stillAttachable(db: Db, mediaId: ObjectId): Promise<boolean> {
  const doc = await col(db, "media").findOne({ _id: mediaId }, { projection: { status: 1 } });
  return Boolean(doc && (MEDIA_ATTACHABLE_STATUSES as readonly string[]).includes(doc.status));
}

/** Reads a stored file for serving. */
export async function readMediaFile(db: Db, storage: MediaStorage, publicId: string, variant: "full" | "thumb", opts: { publishedOnly: boolean }) {
  const doc = await findMediaByPublicId(db, publicId);
  if (!doc) return null;
  if (opts.publishedOnly && doc.status !== "published") return null;
  const file = await storage.get(variantKey(doc.storage.key, variant));
  if (!file) return null;
  return { doc, data: file.data };
}
