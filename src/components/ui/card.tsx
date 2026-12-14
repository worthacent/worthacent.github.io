import type { ComponentProps } from "react";
import { cn } from "./cn";

export function Card({ className, padded = true, ...rest }: ComponentProps<"div"> & { padded?: boolean }) {
  return <div className={cn("rounded-card border border-border bg-white", padded && "p-4 sm:p-5", className)} {...rest} />;
}
