import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

export type AlertTone = "info" | "success" | "warning" | "error";

const TONES: Record<AlertTone, { box: string; Icon: typeof Info; label: string }> = {
  info: { box: "bg-info-bg text-info-fg border-info-fg/20", Icon: Info, label: "Information" },
  success: { box: "bg-success-bg text-success-fg border-success-fg/20", Icon: CircleCheck, label: "Success" },
  warning: { box: "bg-featured-bg text-featured-fg border-featured-fg/20", Icon: TriangleAlert, label: "Warning" },
  error: { box: "bg-danger-bg text-danger-fg border-danger-fg/20", Icon: CircleAlert, label: "Error" },
};

/**
 * Static message box. Set `live` only for messages that appear after a user
 * action, so screen readers announce them (errors assertively, others politely).
 */
export function Alert({
  tone = "info",
  title,
  children,
  live = false,
  className,
}: {
  tone?: AlertTone;
  title?: ReactNode;
  children?: ReactNode;
  live?: boolean;
  className?: string;
}) {
  const { box, Icon, label } = TONES[tone];
  const role = live ? (tone === "error" ? "alert" : "status") : undefined;
  return (
    <div role={role} className={cn("flex gap-3 rounded-card border p-4 text-sm", box, className)}>
      <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0">
        <span className="sr-only">{label}: </span>
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={title ? "mt-1" : undefined}>{children}</div> : null}
      </div>
    </div>
  );
}
