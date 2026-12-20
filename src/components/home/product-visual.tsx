import { Backpack, Coffee, Gift, Headphones, Lamp, Laptop, Package, Shirt, ShoppingBag, Sofa, Sparkles, Watch, type LucideIcon } from "lucide-react";
import Image from "next/image";
import type { DealImage } from "@/features/home/types";
import { cn } from "@/components/ui/cn";

/** Generic product-type icons. Deals without a known type get a neutral package/bag icon. */
const ICONS: Record<string, LucideIcon> = {
  shirt: Shirt,
  headphones: Headphones,
  laptop: Laptop,
  sofa: Sofa,
  gift: Gift,
  sparkles: Sparkles,
  bag: ShoppingBag,
  backpack: Backpack,
  coffee: Coffee,
  lamp: Lamp,
  watch: Watch,
};
const PALETTES = [
  ["#ecfdf5", "#a7f3d0", "#047857"],
  ["#eff6ff", "#bfdbfe", "#1e40af"],
  ["#fef3c7", "#fde68a", "#92400e"],
  ["#f1f5f9", "#cbd5e1", "#334155"],
  ["#fdf2f8", "#fbcfe8", "#9d174d"],
  ["#f5f3ff", "#ddd6fe", "#5b21b6"],
] as const;

/**
 * Deal image. A real image only from an approved host (P3-6) or a published
 * media-library image (D-080); otherwise an
 * ORIGINAL generated visual (soft shapes and a generic icon), which is
 * decorative and never presented as the product.
 */
export function ProductVisual({ image, sizes, className }: { image: DealImage; sizes: string; className?: string }) {
  if (image.kind === "url") {
    return (
      <div className={cn("relative overflow-hidden bg-white", className)}>
        <Image src={image.src} alt={image.alt} fill sizes={sizes} unoptimized={image.src.startsWith("/media/")} className="object-contain" />
      </div>
    );
  }
  const [bg, shape, fg] = PALETTES[image.seed % PALETTES.length];
  // Unknown product type: a neutral package, never an icon that suggests a specific kind of product.
  const Icon = (image.icon && ICONS[image.icon]) || Package;
  return (
    <div aria-hidden="true" className={cn("relative flex items-center justify-center overflow-hidden", className)} style={{ background: bg }}>
      <svg viewBox="0 0 160 120" className="absolute inset-0 size-full" preserveAspectRatio="xMidYMid slice">
        <circle cx={30 + (image.seed % 50)} cy="22" r="38" fill={shape} opacity="0.55" />
        <rect x={90 - (image.seed % 30)} y="70" width="90" height="70" rx="18" fill={shape} opacity="0.4" transform="rotate(-12 120 100)" />
      </svg>
      <Icon className="relative size-12" style={{ color: fg }} strokeWidth={1.5} />
    </div>
  );
}
