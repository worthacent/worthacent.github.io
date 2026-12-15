import { MerchantLogoImage } from "./merchant-logo-image";
import { cn } from "./cn";

export function initialsFor(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

/**
 * Merchant logo, or the merchant's initials when no logo exists.
 * Never substitutes a different or invented logo.
 *
 * - Default: a `size`×`size` square tile, for symbols and compact rows.
 * - `wide`: a full-width box `size` px tall. Square marks and long wordmarks
 *   (e.g. 7.8:1) share the same container and are each shown whole, centred,
 *   at their own aspect ratio (`object-contain`): never cropped or stretched.
 */
export function MerchantLogo({
  name,
  src,
  size = 40,
  wide = false,
  className,
}: {
  name: string;
  src?: string;
  size?: number;
  wide?: boolean;
  className?: string;
}) {
  const box = cn(
    wide ? "flex w-full" : "inline-flex",
    "shrink-0 items-center justify-center overflow-hidden rounded-control border border-border bg-white",
    className,
  );
  const boxStyle = wide
    ? { height: size, paddingBlock: Math.round(size * 0.16), paddingInline: Math.round(size * 0.25) }
    : { width: size, height: size, padding: Math.max(2, Math.round(size * 0.08)) };
  const initials = (
    <span
      className={cn(box, "bg-neutral-bg font-semibold text-neutral-fg")}
      style={{ ...(wide ? { height: size } : { width: size, height: size }), fontSize: Math.max(11, Math.round(size * 0.36)) }}
      aria-hidden="true"
    >
      {initialsFor(name)}
    </span>
  );
  return src ? (
    <MerchantLogoImage
      src={src}
      boxStyle={boxStyle}
      boxClassName={box}
      imageSize={wide ? { width: size * 6, height: size } : { width: size, height: size }}
      fallback={initials}
    />
  ) : (
    initials
  );
}
