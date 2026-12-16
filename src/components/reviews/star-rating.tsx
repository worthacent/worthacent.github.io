import { Star } from "lucide-react";
import { cn } from "@/components/ui/cn";

/** Stars are decorative; the rating is always also given as text. */
export function StarRating({ value, className, size = "size-4" }: { value: number; className?: string; size?: string }) {
  return (
    <p className={cn("flex items-center gap-2", className)}>
      <span className="flex" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star key={i} className={cn(size, i <= Math.round(value) ? "fill-featured text-featured" : "text-border-control")} />
        ))}
      </span>
      <span className="text-sm font-medium text-heading">{Number.isInteger(value) ? value : value.toFixed(1)} out of 5</span>
    </p>
  );
}
