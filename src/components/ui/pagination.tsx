import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "./cn";

/** Page numbers with gaps (1 … 4 5 6 … 20). `hrefFor` builds each page URL (server components only). */
export function pageWindow(current: number, total: number): (number | "gap")[] {
  const pages = new Set([1, total, current - 1, current, current + 1].filter((p) => p >= 1 && p <= total));
  const sorted = [...pages].sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  sorted.forEach((p, i) => {
    const prev = sorted[i - 1];
    // A gap that would hide exactly one page shows that page instead.
    if (prev !== undefined && p - prev === 2) out.push(prev + 1);
    else if (prev !== undefined && p - prev > 2) out.push("gap");
    out.push(p);
  });
  return out;
}

/** Stable keys: there are at most two gaps, one before and one after the current page. */
function withKeys(pages: (number | "gap")[]) {
  let gaps = 0;
  return pages.map((p) => ({ p, key: p === "gap" ? `gap-${gaps++ === 0 ? "start" : "end"}` : String(p) }));
}

export function Pagination({
  current,
  total,
  hrefFor,
}: {
  current: number;
  total: number;
  hrefFor: (page: number) => string;
}) {
  if (total <= 1) return null;
  const item = "inline-flex h-11 min-w-11 items-center justify-center rounded-control px-3 text-sm";
  return (
    <nav aria-label="Pagination">
      <ul className="flex flex-wrap items-center gap-1">
        <li>
          {current > 1 ? (
            <Link href={hrefFor(current - 1)} className={cn(item, "text-brand-700 hover:bg-bg-alt")} rel="prev">
              <ChevronLeft aria-hidden="true" className="size-4" />
              <span>Previous</span>
            </Link>
          ) : null}
        </li>
        {withKeys(pageWindow(current, total)).map(({ p, key }) =>
          p === "gap" ? (
            <li key={key} aria-hidden="true" className={cn(item, "text-muted")}>
              …
            </li>
          ) : (
            <li key={p}>
              <Link
                href={hrefFor(p)}
                aria-current={p === current ? "page" : undefined}
                className={cn(
                  item,
                  p === current ? "bg-brand-700 font-semibold text-white" : "text-heading hover:bg-bg-alt",
                )}
              >
                <span className="sr-only">Page </span>
                {p}
              </Link>
            </li>
          ),
        )}
        <li>
          {current < total ? (
            <Link href={hrefFor(current + 1)} className={cn(item, "text-brand-700 hover:bg-bg-alt")} rel="next">
              <span>Next</span>
              <ChevronRight aria-hidden="true" className="size-4" />
            </Link>
          ) : null}
        </li>
      </ul>
    </nav>
  );
}
