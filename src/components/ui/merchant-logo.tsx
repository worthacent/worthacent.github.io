import Image from "next/image";
import { cn } from "./cn";

export function initialsFor(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

/**
 * Merchant logo, or the merchant's initials when no logo exists.
 * Never substitutes a different or invented logo.
 */
export function MerchantLogo({
  name,
  src,
  size = 40,
  className,
}: {
  name: string;
  src?: string;
  size?: number;
  className?: string;
}) {
  const box = cn(
    "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-control border border-border bg-white",
    className,
  );
  if (src) {
    return (
      <span className={box} style={{ width: size, height: size }}>
        <Image src={src} alt={`${name} logo`} width={size} height={size} className="object-contain" />
      </span>
    );
  }
  return (
    <span
      className={cn(box, "bg-neutral-bg font-semibold text-neutral-fg")}
      style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.36)) }}
      aria-hidden="true"
    >
      {initialsFor(name)}
    </span>
  );
}
