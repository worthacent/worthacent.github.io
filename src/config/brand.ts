import type { Metadata } from "next";
import { SITE } from "./site";

/**
 * Official WorthACent brand assets (D-056). Source: the owner-supplied
 * `worth-a-cent-brand-pack` (raster PNG and ICO only; no vector logo exists).
 * Files are served unchanged from `public/` at stable URLs; nothing here is
 * resized, recoloured or re-encoded. One place for every brand image URL.
 */

/** Supplied horizontal logo files (4:1 canvas, transparent background). */
const logoFiles = (tone: "light" | "dark") =>
  ([400, 600, 1200] as const).map((w) => ({ src: `/brand/logos/${tone}/logo-${w}x${w / 4}.png`, width: w }));

export const BRAND_LOGO = {
  /** Navy and green artwork for light backgrounds. */
  light: logoFiles("light"),
  /** Off-white artwork for dark backgrounds. */
  dark: logoFiles("dark"),
  /** Canvas aspect ratio (width / height) of every supplied logo file. */
  aspect: 4,
} as const;

/** Favicons and touch icons, declared through the root layout's metadata. */
export const BRAND_ICONS = {
  /** Multi-size ICO (16–256px) at the root, where browsers request it. */
  ico: "/favicon.ico",
  png: [16, 32, 48, 64, 256].map((s) => ({ url: `/brand/favicons/favicon-${s}x${s}.png`, size: s })),
  /** Opaque white background as supplied. 180×180 is the primary icon. */
  apple: [180, 167, 152, 120].map((s) => ({ url: `/brand/apple/apple-touch-icon-${s}x${s}.png`, size: s })),
} as const;

/** Default brand-level sharing image. Pages with their own image override it. */
export const BRAND_OG_IMAGE = {
  url: "/brand/social/og-image-1200x630.png",
  width: 1200,
  height: 630,
  type: "image/png",
  alt: "WorthACent logo",
} as const;

/**
 * Default Open Graph fields. Next.js merges metadata per top-level key, so a
 * page that sets `openGraph` spreads these first and may then replace
 * `images` with its own (store pages, articles).
 */
export const defaultOpenGraph = {
  type: "website",
  siteName: SITE.name,
  images: [{ ...BRAND_OG_IMAGE }],
} satisfies NonNullable<Metadata["openGraph"]>;

/** X (Twitter) large-image card with the same default image. */
export const defaultTwitter = {
  card: "summary_large_image",
  images: [{ url: BRAND_OG_IMAGE.url, alt: BRAND_OG_IMAGE.alt, width: BRAND_OG_IMAGE.width, height: BRAND_OG_IMAGE.height }],
} satisfies NonNullable<Metadata["twitter"]>;

/** Square logo for Organization structured data (Google: at least 112×112). */
export const BRAND_ORGANIZATION_LOGO = { url: "/brand/seo/organization-logo-512x512.png", width: 512, height: 512 } as const;

/**
 * Brand identity for structured data. Stable `@id`s let every page refer to
 * the same Organization and WebSite instead of repeating them. No legal name,
 * address, social profiles or other details exist yet, so none are given.
 */
export function brandIdentity(siteUrl: string = SITE.url ?? "https://worthacent.com") {
  const base = siteUrl.replace(/\/+$/, "");
  return {
    name: SITE.name,
    url: `${base}/`,
    organizationId: `${base}/#organization`,
    websiteId: `${base}/#website`,
    logo: { ...BRAND_ORGANIZATION_LOGO, url: `${base}${BRAND_ORGANIZATION_LOGO.url}` },
  };
}
