import type { ObjectId } from "mongodb";
import type { MediaInputType, MediaKind, MediaRightsBasis, MediaStatus } from "./limits";

export * from "./limits";

/**
 * A media library item (Phase 8D, D-080). The image bytes live in the storage
 * provider (MongoDB GridFS today, `storage.ts`); this document holds what staff
 * and the site need: purpose, status, alt text, rights, and file details.
 *
 * `status` "deleting" is transient: it is set first when an unused item is
 * deleted, so nothing can attach it while the files are removed.
 */
export type MediaFileInfo = { type: "image/webp"; bytes: number; width: number; height: number };

export type MediaDoc = {
  _id: ObjectId;
  publicId: string;
  kind: MediaKind;
  status: MediaStatus | "deleting";
  title: string;
  alt: string;
  attribution?: string;
  rights: { basis: MediaRightsBasis; note?: string; confirmedBy: ObjectId; confirmedAt: Date };
  original: { name: string; type: MediaInputType; bytes: number; width: number; height: number };
  file: MediaFileInfo;
  thumb: MediaFileInfo;
  /** Provider name and the key prefix of this item's files (`<key>/full.webp`, `<key>/thumb.webp`). */
  storage: { provider: "gridfs"; key: string };
  /** SHA-256 of the processed image, to find exact duplicates. */
  contentHash: string;
  uploadedBy: ObjectId;
  publishedAt?: Date;
  publishedBy?: ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

/** GridFS records of the `media_files` bucket (written by the MongoDB driver). */
export type MediaFileDoc = { _id: ObjectId; length: number; chunkSize: number; uploadDate: Date; filename: string; metadata?: { contentType?: string } };
export type MediaChunkDoc = { _id: ObjectId; files_id: ObjectId; n: number; data: unknown };

export const MEDIA_ATTACHABLE_STATUSES = ["draft", "published"] as const;
