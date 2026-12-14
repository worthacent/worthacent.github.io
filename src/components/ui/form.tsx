import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

export type FieldA11yProps = {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  required?: boolean;
};

/**
 * Label, hint, error and the ARIA wiring between them (WCAG 1.3.1, 3.3.1, 3.3.2).
 * The control is rendered by the caller with the props passed to `children`.
 */
export function FormField({
  id,
  label,
  hint,
  error,
  required = false,
  children,
  className,
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  children: (a11y: FieldA11yProps) => ReactNode;
  className?: string;
}) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-heading">
        {label}
        {required ? (
          <span className="text-danger" aria-hidden="true">
            {" "}
            *
          </span>
        ) : null}
        {required ? <span className="sr-only"> (required)</span> : null}
      </label>
      {hint ? (
        <p id={hintId} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined, required })}
      {error ? (
        <p id={errorId} className="text-sm font-medium text-danger-fg">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const CONTROL =
  "w-full rounded-control border border-border-control bg-white px-3 text-base text-body placeholder:text-muted " +
  "transition-colors hover:border-muted-strong focus:border-brand-700 focus:outline-2 focus:outline-offset-0 focus:outline-brand-500 " +
  "aria-[invalid=true]:border-danger disabled:cursor-not-allowed disabled:bg-bg-alt";

export function Input({ className, ...rest }: ComponentProps<"input">) {
  return <input className={cn(CONTROL, "h-11", className)} {...rest} />;
}

export function Textarea({ className, rows = 4, ...rest }: ComponentProps<"textarea">) {
  return <textarea rows={rows} className={cn(CONTROL, "py-2.5", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: ComponentProps<"select">) {
  return (
    <select className={cn(CONTROL, "h-11 pr-8", className)} {...rest}>
      {children}
    </select>
  );
}

function ChoiceControl({
  type,
  label,
  hint,
  className,
  ...rest
}: { type: "checkbox" | "radio"; label: ReactNode; hint?: ReactNode } & Omit<ComponentProps<"input">, "type">) {
  return (
    <label className={cn("flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm text-body", className)}>
      <input type={type} className="mt-0.5 size-5 shrink-0 accent-brand-700" {...rest} />
      <span>
        <span className="font-medium text-heading">{label}</span>
        {hint ? <span className="block text-muted">{hint}</span> : null}
      </span>
    </label>
  );
}

export function Checkbox(props: { label: ReactNode; hint?: ReactNode } & Omit<ComponentProps<"input">, "type">) {
  return <ChoiceControl type="checkbox" {...props} />;
}

export function Radio(props: { label: ReactNode; hint?: ReactNode } & Omit<ComponentProps<"input">, "type">) {
  return <ChoiceControl type="radio" {...props} />;
}
