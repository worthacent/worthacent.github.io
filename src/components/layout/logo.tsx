import Link from "next/link";
import { SITE } from "@/config/site";
import { cn } from "@/components/ui/cn";

/** Temporary wordmark and ¢ mark (D-029). Replaceable by a professional logo without layout changes. */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={cn("shrink-0", className)}>
      <rect width="32" height="32" rx="7" fill="#047857" />
      {/* Cent sign: open C with a vertical stroke */}
      <path d="M20.5 11.2a6 6 0 1 0 0 9.6" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M16 7.5v17" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link href="/" aria-label={`${SITE.name} home`} className={cn("inline-flex h-11 shrink-0 items-center gap-2 rounded-control", className)}>
      <LogoMark />
      <span aria-hidden="true" className="text-xl font-semibold tracking-tight">
        <span className="text-heading">Worth</span>
        <span className="text-brand-700">ACent</span>
      </span>
    </Link>
  );
}
