/**
 * Media library rules (Phase 8D, decision A, D-080). Browser-safe: no server
 * imports, so forms can show the same limits the server enforces.
 *
 * Every upload is re-encoded on the server (WebP, metadata removed), so the
 * stored file is never the uploaded bytes. Output limits follow decision A:
 * logos at most 200 KB, other images at most 1 MB.
 */

export const MEDIA_KINDS = ["logo", "deal_image", "article_image", "author_image", "banner", "social", "asset"] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export type MediaKindSpec = {
  label: string;
  /** Where it is used, shown on the upload form. */
  use: string;
  /** Smallest accepted upload, in pixels. */
  minWidth: number;
  minHeight: number;
  /** The processed image fits inside this box (never enlarged). */
  maxWidth: number;
  maxHeight: number;
  /** Largest processed file, in bytes. */
  maxOutputBytes: number;
};

const KB = 1024;

export const MEDIA_KIND_SPECS: Record<MediaKind, MediaKindSpec> = {
  logo: { label: "Merchant logo", use: "Store pages, cards and search", minWidth: 64, minHeight: 64, maxWidth: 512, maxHeight: 512, maxOutputBytes: 200 * KB },
  deal_image: { label: "Deal image", use: "Deal pages and deal cards", minWidth: 200, minHeight: 200, maxWidth: 1600, maxHeight: 1600, maxOutputBytes: 1024 * KB },
  article_image: { label: "Article featured image", use: "Articles and research (milestone 8E)", minWidth: 600, minHeight: 300, maxWidth: 1600, maxHeight: 1200, maxOutputBytes: 1024 * KB },
  author_image: { label: "Author photo", use: "Author profiles (milestone 8E)", minWidth: 200, minHeight: 200, maxWidth: 600, maxHeight: 600, maxOutputBytes: 1024 * KB },
  banner: { label: "Homepage banner", use: "The homepage promotional banner", minWidth: 1200, minHeight: 300, maxWidth: 2400, maxHeight: 1200, maxOutputBytes: 1024 * KB },
  social: { label: "Social sharing image", use: "Link previews (Phase 10)", minWidth: 600, minHeight: 315, maxWidth: 1200, maxHeight: 1200, maxOutputBytes: 1024 * KB },
  asset: { label: "Other website image", use: "Other approved website images", minWidth: 64, minHeight: 64, maxWidth: 1600, maxHeight: 1600, maxOutputBytes: 1024 * KB },
};

/** Accepted upload formats, detected from the file's bytes (never its name or browser-declared type). No SVG, GIF or HEIC. */
export const MEDIA_INPUT_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type MediaInputType = (typeof MEDIA_INPUT_TYPES)[number];
export const MEDIA_ACCEPT = ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";

/** Largest upload, before processing. */
export const MEDIA_MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
/** Largest upload dimensions, before processing (decompression-bomb guard). */
export const MEDIA_MAX_INPUT_EDGE = 8000;
export const MEDIA_MAX_INPUT_PIXELS = 40_000_000;

/** Thumbnails for the library grid and pickers. */
export const MEDIA_THUMB_EDGE = 320;

export const MEDIA_STATUSES = ["draft", "published", "archived"] as const;
export type MediaStatus = (typeof MEDIA_STATUSES)[number];
export const MEDIA_STATUS_LABELS: Record<MediaStatus, string> = { draft: "Draft", published: "Published", archived: "Archived" };

/**
 * Why WorthACent may use the image. Anything other than its own work needs a
 * note saying who gave permission or which licence applies, and the uploader
 * confirms it (owner rule: no third-party images without confirmed rights).
 */
export const MEDIA_RIGHTS_BASES = ["own_work", "merchant_permission", "licensed", "public_domain"] as const;
export type MediaRightsBasis = (typeof MEDIA_RIGHTS_BASES)[number];
export const MEDIA_RIGHTS_LABELS: Record<MediaRightsBasis, string> = {
  own_work: "Created by WorthACent",
  merchant_permission: "Written permission from the merchant or rights holder",
  licensed: "Licensed (licence terms recorded)",
  public_domain: "Public domain or CC0 (source recorded)",
};

export const MEDIA_TITLE_MAX = 120;
export const MEDIA_ALT_MAX = 200;
export const MEDIA_ATTRIBUTION_MAX = 200;
export const MEDIA_RIGHTS_NOTE_MAX = 500;
export const MEDIA_FILENAME_MAX = 120;

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 102.4) / 10} KB`;
  return `${Math.round(bytes / (1024 * 102.4)) / 10} MB`;
}

/** The public address of a published media file. */
export function publicMediaPath(publicId: string, variant: "full" | "thumb" = "full"): string {
  return `/media/${publicId}/${variant}.webp`;
}

/** The staff-only preview address (any status; signed-in staff with `content.manage`). */
export function adminMediaPath(publicId: string, variant: "full" | "thumb" = "full"): string {
  return `/admin/media/file/${publicId}/${variant}.webp`;
}
