import type { ComponentProps } from "react";
import { cn } from "./cn";

/** Long-form text styles (guides, policies). Max ~70ch line length for readability. */
export function Prose({ className, ...rest }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "max-w-[70ch] text-base leading-7 text-body",
        "[&_h2]:mt-8 [&_h2]:text-h2 [&_h3]:mt-6 [&_h3]:text-h3 [&_p]:mt-4",
        "[&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:mt-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:mt-1",
        "[&_a]:text-brand-700 [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:text-brand-900",
        className,
      )}
      {...rest}
    />
  );
}
