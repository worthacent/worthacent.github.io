import "server-only";
import type { Db, ObjectId } from "mongodb";
import { col } from "@/lib/db/collections";
import { isDisplayableImageSrc } from "@/config/images";
import { publicMediaPath } from "./limits";

/**
 * Public image addresses (Phase 8D, D-080). Only PUBLISHED media items get an
 * address; a draft, archived or deleted item resolves to nothing, so the page
 * keeps its existing placeholder (merchant initials, generated deal visual).
 * Until the `media` collection exists, nothing resolves.
 */
export type PublishedMedia = Map<string, { src: string; alt: string; width: number; height: number }>;

export async function publishedMedia(db: Db, ids: readonly (ObjectId | undefined | null)[]): Promise<PublishedMedia> {
  const unique = [...new Map(ids.filter((i): i is ObjectId => Boolean(i)).map((i) => [i.toHexString(), i])).values()];
  const map: PublishedMedia = new Map();
  if (!unique.length) return map;
  const rows = await col(db, "media")
    .find({ _id: { $in: unique }, status: "published" }, { projection: { publicId: 1, alt: 1, file: 1 } })
    .toArray();
  for (const r of rows) map.set(r._id.toHexString(), { src: publicMediaPath(r.publicId), alt: r.alt, width: r.file.width, height: r.file.height });
  return map;
}

/** A published banner-kind image, for the homepage banner; null otherwise (no banner shown). */
export async function publishedBanner(db: Db, mediaId: ObjectId): Promise<{ src: string; width: number; height: number } | null> {
  const r = await col(db, "media").findOne({ _id: mediaId, status: "published", kind: "banner" }, { projection: { publicId: 1, file: 1 } });
  return r ? { src: publicMediaPath(r.publicId), width: r.file.width, height: r.file.height } : null;
}

/** A store's logo: its published media-library logo, else an approved-host URL, else none (initials). */
export function storeLogoSrc(store: { logoMediaId?: ObjectId; logoUrl?: string }, media: PublishedMedia): string | undefined {
  const fromLibrary = store.logoMediaId ? media.get(store.logoMediaId.toHexString())?.src : undefined;
  if (fromLibrary) return fromLibrary;
  // Already-resolved rows keep their library path, so resolving twice is harmless.
  return isDisplayableImageSrc(store.logoUrl) ? store.logoUrl : undefined;
}

/** The first displayable deal image: a published library image or an approved-host URL. */
export function dealImage(images: readonly { mediaId?: ObjectId; url?: string; alt: string }[], media: PublishedMedia): { src: string; alt: string } | undefined {
  for (const i of images) {
    if (i.mediaId) {
      const m = media.get(i.mediaId.toHexString());
      if (m) return { src: m.src, alt: i.alt || m.alt };
    } else if (isDisplayableImageSrc(i.url)) return { src: i.url, alt: i.alt };
  }
  return undefined;
}

export function dealImages(images: readonly { mediaId?: ObjectId; url?: string; alt: string }[], media: PublishedMedia): { src: string; alt: string }[] {
  const out: { src: string; alt: string }[] = [];
  for (const i of images) {
    const one = dealImage([i], media);
    if (one) out.push(one);
  }
  return out;
}

/**
 * Store rows as read for public pages, with `logoUrl` replaced by the
 * displayable logo: a published library logo, else an approved-host URL, else
 * none. `logoMediaId` is removed. One query for all rows.
 */
export async function withLibraryLogos<T extends { logoMediaId?: ObjectId; logoUrl?: string }>(db: Db, rows: T[]): Promise<T[]> {
  const media = await publishedMedia(db, rows.map((r) => r.logoMediaId));
  return rows.map((r) => {
    const src = storeLogoSrc(r, media);
    const { logoMediaId: _m, logoUrl: _u, ...rest } = r;
    void _m;
    void _u;
    return (src ? { ...rest, logoUrl: src } : rest) as T;
  });
}

/** Deal rows with library images turned into displayable URL images; unpublished library images are dropped. */
export async function withLibraryDealImages<T extends { images: { mediaId?: ObjectId; url?: string; alt: string }[] }>(db: Db, rows: T[]): Promise<T[]> {
  const media = await publishedMedia(db, rows.flatMap((r) => r.images.map((i) => i.mediaId)));
  return rows.map((r) => ({ ...r, images: dealImages(r.images, media).map((i) => ({ url: i.src, alt: i.alt })) }));
}
