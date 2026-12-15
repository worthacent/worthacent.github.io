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
