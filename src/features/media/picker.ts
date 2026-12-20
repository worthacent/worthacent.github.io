import "server-only";
import type { Db, ObjectId } from "mongodb";
import { mediaLibraryReady } from "@/lib/auth/readiness";
import { col } from "@/lib/db/collections";
import { adminMediaPath, type MediaKind } from "./limits";
import { listAttachableMedia } from "./repository";

export type MediaPickerData = { options: { publicId: string; title: string; alt: string; status: string; thumb: string }[]; current: string };

/**
 * Choices for a media picker in an admin form (D-080), plus the public ID of
 * the image the record uses now. Null until the media library exists, so forms
 * keep working without it.
 */
export async function mediaPickerData(db: Db, kind: MediaKind, currentId?: ObjectId): Promise<MediaPickerData | null> {
  if (!(await mediaLibraryReady(db))) return null;
  const [items, current] = await Promise.all([
    listAttachableMedia(db, kind),
    currentId ? col(db, "media").findOne({ _id: currentId }, { projection: { publicId: 1 } }) : null,
  ]);
  return {
    options: items.map((m) => ({ publicId: m.publicId, title: m.title, alt: m.alt, status: m.status, thumb: adminMediaPath(m.publicId, "thumb") })),
    current: current?.publicId ?? "",
  };
}
