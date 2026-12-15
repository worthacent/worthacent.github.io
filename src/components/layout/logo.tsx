import Link from "next/link";
import { BRAND_LOGO } from "@/config/brand";
import { SITE } from "@/config/site";
import { cn } from "@/components/ui/cn";

/**
 * Display boxes for the official horizontal logo (D-056). Each keeps the
 * supplied 4:1 canvas, so the artwork is never stretched or cropped; `sizes`
 * matches the CSS width so the browser picks the smallest sufficient file.
 * Measured in the real header at 320, 390, 768, 1024 and 1440px.
 */
const SIZES = {
  /** Header and mobile menu: 160×40 below 640px, 168×42 from 640px (wider would squeeze the signed-in desktop search at 1280px). */
  header: { box: "h-10 w-40 sm:h-[42px] sm:w-42", sizes: "(min-width: 640px) 168px, 160px" },
  /** Footer: 176×44 at every width. */
  footer: { box: "h-11 w-44", sizes: "176px" },
} as const;

type LogoSize = keyof typeof SIZES;

/**
 * The official logo image alone. Decorative (`alt=""`) because every use sits
 * inside a link or region that already names the brand. Served unchanged from
 * the supplied PNGs (no re-encoding, which would soften the wordmark), so a
 * plain <img> with a width-descriptor srcset is used instead of next/image.
 */
export function BrandLogoImage({
  size = "header",
  tone = "light",
  priority = false,
  className,
}: {
  size?: LogoSize;
  tone?: "light" | "dark";
  /** Above the fold: load eagerly with high priority. Otherwise lazy. */
  priority?: boolean;
  className?: string;
}) {
  const files = BRAND_LOGO[tone];
  return (
    // eslint-disable-next-line @next/next/no-img-element -- supplied pre-sized PNGs served as-is (see above)
    <img
      src={files[0].src}
      srcSet={files.map((f) => `${f.src} ${f.width}w`).join(", ")}
      sizes={SIZES[size].sizes}
      width={files[0].width}
      height={files[0].width / BRAND_LOGO.aspect}
      alt=""
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding="async"
      draggable={false}
      data-brand-logo={tone}
      className={cn("block max-w-none shrink-0 object-contain select-none", SIZES[size].box, className)}
    />
  );
}

/**
 * The brand logo linking to the homepage: the one component every page header,
 * menu and footer uses, so future pages inherit the same branding.
 */
export function Logo({
  size = "header",
  tone = "light",
  priority = size === "header",
  className,
}: {
  size?: LogoSize;
  tone?: "light" | "dark";
  priority?: boolean;
  className?: string;
}) {
  return (
    <Link href="/" aria-label={`${SITE.name} homepage`} className={cn("inline-flex min-h-11 shrink-0 items-center rounded-control", className)}>
      <BrandLogoImage size={size} tone={tone} priority={priority} />
    </Link>
  );
}
