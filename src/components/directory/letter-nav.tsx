import Link from "next/link";
import { letterA11yLabel, letterLabel } from "@/config/navigation";
import type { LetterCount } from "@/features/directory/types";
import { cn } from "@/components/ui/cn";

/**
 * A–Z and # navigation (§15). A letter without published stores is shown but
 * not linked, so no link leads to an empty page. The current letter carries
 * aria-current. Every target is at least 44×44 px.
 */
export function LetterNav({
  letters,
  current,
  hrefFor,
  allHref,
  query = "",
}: {
  letters: LetterCount[];
  current: string | null;
  hrefFor: (bucket: string) => string;
  /** "All" link (the whole directory). */
  allHref: string;
  /** Query string kept on every link (e.g. "?category=fashion"). */
  query?: string;
}) {
  const item = "inline-flex size-11 items-center justify-center rounded-control text-base font-semibold";
  return (
    <nav aria-label="Stores by letter">
      <ul className="flex flex-wrap gap-1">
        <li>
          <Link
            href={`${allHref}${query}`}
            aria-current={current === null ? "page" : undefined}
            className={cn(item, "w-auto px-3", current === null ? "bg-brand-700 text-white" : "bg-bg-alt text-heading hover:bg-brand-50 hover:text-brand-700")}
          >
            All
          </Link>
        </li>
        {letters.map(({ bucket, count }) => (
          <li key={bucket}>
            {count > 0 ? (
              <Link
                href={`${hrefFor(bucket)}${query}`}
                aria-label={letterA11yLabel(bucket)}
                aria-current={current === bucket ? "page" : undefined}
                className={cn(item, current === bucket ? "bg-brand-700 text-white" : "bg-bg-alt text-heading hover:bg-brand-50 hover:text-brand-700")}
              >
                {letterLabel(bucket)}
              </Link>
            ) : (
              <span className={cn(item, "text-muted/60")} aria-label={`${letterA11yLabel(bucket)}: none yet`} role="img">
                {letterLabel(bucket)}
              </span>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
