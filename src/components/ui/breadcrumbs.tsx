import Link from "next/link";
import { ChevronRight } from "lucide-react";

/** Last item is the current page (no link). JSON-LD BreadcrumbList is added with real pages (Phase 3+). */
export function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="text-sm">
      <ol className="flex flex-wrap items-center gap-1 text-muted">
        {items.map((item, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${item.href ?? ""}|${item.label}`} className="flex items-center gap-1">
              {item.href && !last ? (
                <Link href={item.href} className="inline-flex min-h-11 min-w-11 items-center rounded-sm text-brand-700 underline-offset-2 hover:underline">
                  {item.label}
                </Link>
              ) : (
                <span aria-current={last ? "page" : undefined} className={last ? "text-heading" : undefined}>
                  {item.label}
                </span>
              )}
              {!last ? <ChevronRight aria-hidden="true" className="size-4" /> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
