import { LoaderCircle } from "lucide-react";
import { cn } from "./cn";

/** `label` is announced to screen readers; pass "" when the parent already says it is busy. */
export function Spinner({ size = 20, label = "Loading", className }: { size?: number; label?: string; className?: string }) {
  return (
    <span role={label ? "status" : undefined} className={cn("inline-flex items-center", className)}>
      <LoaderCircle aria-hidden="true" className="animate-spin" width={size} height={size} />
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  );
}
