import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

/** Square icon-only button. `label` is required: it is the accessible name. */
export function IconButton({
  label,
  icon,
  className,
  type = "button",
  ...rest
}: { label: string; icon: ReactNode } & Omit<ComponentProps<"button">, "aria-label" | "children">) {
  return (
    <button
      type={type}
      aria-label={label}
      className={cn(
        "inline-flex size-11 shrink-0 items-center justify-center rounded-control text-heading transition-colors hover:bg-bg-alt",
        className,
      )}
      {...rest}
    >
      {icon}
    </button>
  );
}
