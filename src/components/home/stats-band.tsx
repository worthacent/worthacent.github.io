import { formatCount } from "@/features/home/labels";
import type { StatTile } from "@/features/home/types";
import { formatDate } from "@/lib/format";
import { Container } from "@/components/ui/container";

/**
 * Exact, nonzero database counts only (§8 Section 3, D-044). Numbers sit on
 * one line at the top of every tile, labels below (DOM order dt, dd for a
 * correct description list; visual order by `order-*`). Counts below one
 * million are shown exactly; an abbreviated count also shows its exact value.
 */
export function StatsBand({ tiles, asOf }: { tiles: StatTile[]; asOf: string }) {
  return (
    <section aria-labelledby="home-stats-title" className="border-b border-border bg-white">
      <Container className="py-6 sm:py-8">
        <h2 id="home-stats-title" className="sr-only">
          WorthACent in numbers
        </h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {tiles.map((t) => {
            const n = formatCount(t.value);
            return (
              <div key={t.key} className="flex flex-col justify-start rounded-card bg-bg-alt px-4 py-3">
                <dt className="order-2 mt-1 text-sm leading-snug text-muted-strong">{t.label}</dt>
                <dd className="order-1 text-2xl leading-tight font-bold text-heading tabular-nums">
                  {n.short}
                  {n.short !== n.exact ? <span className="block text-xs font-medium text-muted-strong">{n.exact} exactly</span> : null}
                </dd>
              </div>
            );
          })}
        </dl>
        <p className="mt-3 text-xs text-muted">
          As of <time dateTime={asOf}>{formatDate(new Date(asOf))}</time>. Counts come directly from our records.
        </p>
      </Container>
    </section>
  );
}
