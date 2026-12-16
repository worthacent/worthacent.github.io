"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui/cn";

export const ACCOUNT_SECTIONS = [
  { href: "/account/", label: "Overview" },
  { href: "/account/profile/", label: "Profile & security" },
  { href: "/account/saved/", label: "Saved" },
  { href: "/account/coupons/", label: "My coupons" },
  { href: "/account/deals/", label: "My deals" },
  { href: "/account/reviews/", label: "My reviews" },
  { href: "/account/notifications/", label: "Notifications" },
] as const;

/** Section navigation for the account area. Scrolls horizontally on small screens. */
export function AccountNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Account" className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
      <ul className="flex gap-1 lg:flex-col">
        {ACCOUNT_SECTIONS.map((s) => {
          const current = pathname === s.href;
          return (
            <li key={s.href} className="shrink-0">
              <Link
                href={s.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center rounded-control px-3 text-sm font-medium whitespace-nowrap",
                  current ? "bg-brand-50 text-brand-900" : "text-heading hover:bg-bg-alt",
                )}
              >
                {s.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
