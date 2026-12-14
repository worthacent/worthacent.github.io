import type { ReactNode } from "react";
import { cn } from "./cn";

export type BadgeTone = "neutral" | "verified" | "featured" | "danger" | "info" | "brand";

const TONES: Record<BadgeTone, string> = {
  neutral: "bg-neutral-bg text-neutral-fg",
  verified: "bg-success-bg text-success-fg",
  featured: "bg-featured-bg text-featured-fg",
  danger: "bg-danger-bg text-danger-fg",
  info: "bg-info-bg text-info-fg",
  brand: "bg-brand-700 text-white",
};

/** Small pill label. Always text (optionally with an icon): colour is never the only signal. */
export function Badge({
  tone = "neutral",
  icon,
  children,
  className,
}: {
  tone?: BadgeTone;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {icon}
      {children}
    </span>
  );
}
