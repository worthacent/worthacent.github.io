import type { ComponentProps } from "react";
import { cn } from "./cn";

/** Page-width wrapper: 1200px max (D-029), 16px gutters on mobile, 24px from sm. */
export function Container({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cn("mx-auto w-full max-w-site px-4 sm:px-6", className)} {...rest} />;
}
