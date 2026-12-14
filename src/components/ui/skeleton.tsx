import { cn } from "./cn";

/** Decorative loading placeholder. Pair with a visible or sr-only "Loading" status. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-control bg-neutral-bg", className)} />;
}
