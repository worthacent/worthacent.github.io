/**
 * Approved external image hosts (P3-6, D-044). EMPTY until the owner approves a
 * source in writing. Merchant logos and deal images are shown ONLY when their
 * URL is https on one of these exact hosts; otherwise logos fall back to
 * initials and deal cards that need an image are not shown. The import tool
 * rejects image URLs on any other host (no hotlinking without permission).
 *
 * This list also feeds `images.remotePatterns` in next.config.ts, so next/image
 * refuses every other host. Adding a host is a reviewed code change.
 */
export const APPROVED_IMAGE_HOSTS: readonly string[] = [];

export function isApprovedImageUrl(value: string | undefined, hosts: readonly string[] = APPROVED_IMAGE_HOSTS): boolean {
  if (!value || value.length > 2048) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return false;
  return hosts.includes(url.hostname.toLowerCase());
}

/**
 * Our own media-library files (D-080): published images served by `/media/`.
 * These paths are produced only when pages are read (`features/media/public.ts`),
 * for published items; they are never stored in a record.
 */
export const LIBRARY_IMAGE_PATH = /^\/media\/[0-9A-Za-z]{12}\/(?:full|thumb)\.webp$/;

/** A source the site may display: an approved external host or a published library image. */
export function isDisplayableImageSrc(value: string | undefined): value is string {
  return Boolean(value) && (LIBRARY_IMAGE_PATH.test(value!) || isApprovedImageUrl(value));
}
