import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";
import { Spinner } from "./spinner";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "link";
export type ButtonSize = "sm" | "md" | "lg";

const BASE =
  "inline-flex items-center justify-center gap-2 rounded-control font-medium whitespace-nowrap transition-colors " +
  "disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-brand-700 text-white hover:bg-brand-900 active:bg-brand-900",
  secondary: "border border-border bg-bg-alt text-heading hover:bg-neutral-bg",
  outline: "border border-brand-700 bg-white text-brand-700 hover:bg-brand-50",
  ghost: "text-heading hover:bg-bg-alt",
  danger: "bg-danger text-white hover:bg-danger-fg",
  link: "text-brand-700 underline underline-offset-2 hover:text-brand-900",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-9 px-3 text-sm",
  md: "h-11 px-4 text-sm", // 44px: comfortable touch target
  lg: "h-12 px-5 text-base",
};

export function buttonClasses(variant: ButtonVariant = "primary", size: ButtonSize = "md", className?: string) {
  return cn(BASE, VARIANTS[variant], variant === "link" ? "h-auto px-0" : SIZES[size], className);
}

type CommonProps = { variant?: ButtonVariant; size?: ButtonSize; icon?: ReactNode };

export function Button({
  variant,
  size,
  icon,
  loading = false,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: CommonProps & { loading?: boolean } & ComponentProps<"button">) {
  return (
    <button
      type={type}
      className={buttonClasses(variant, size, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner size={16} label="" /> : icon}
      {children}
    </button>
  );
}

/** A link styled as a button. Use for navigation; use <Button> for actions. */
export function ButtonLink({
  variant,
  size,
  icon,
  className,
  children,
  ...rest
}: CommonProps & ComponentProps<typeof Link>) {
  return (
    <Link className={buttonClasses(variant, size, className)} {...rest}>
      {icon}
      {children}
    </Link>
  );
}
