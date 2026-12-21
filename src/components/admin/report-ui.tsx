import type { ReactNode } from "react";

/**
 * Report building blocks (Phase 9, D-082). Server components, no client code.
 *
 * Charts are one series each, in the brand colour, so no legend is needed and
 * nothing depends on colour. The bars are decorative (aria-hidden): every
 * chart sits beside a table with the same numbers, which is what screen
 * readers and keyboard users read. Each bar carries a native tooltip.
 */

const num = new Intl.NumberFormat("en-US");
export const formatNumber = (n: number) => num.format(n);

export function ReportSection({ id, title, description, children, action }: { id: string; title: string; description?: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <section aria-labelledby={id} className="mt-10 min-w-0" data-testid={`report-${id}`}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={id} className="text-h3">
          {title}
        </h2>
        {action}
      </div>
      {description ? <div className="mb-4 max-w-3xl text-sm text-muted-strong">{description}</div> : null}
      {children}
    </section>
  );
}

export function Figure({ label, value, hint, testId }: { label: string; value: string | number; hint?: string; testId?: string }) {
  return (
    <div className="rounded-card border border-border bg-white p-4">
      <dt className="text-sm text-muted-strong">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold text-heading tabular-nums" data-testid={testId}>
        {typeof value === "number" ? num.format(value) : value}
      </dd>
      {hint ? <dd className="mt-1 text-xs text-muted-strong">{hint}</dd> : null}
    </div>
  );
}

export const figureGrid = "grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4";

/**
 * Vertical bars from a zero baseline. 4 px rounded tops, 2 px gaps, a
 * recessive baseline. Shown only when at least one value is above zero: an
 * all-zero chart would be a flat line that says less than the table.
 */
export function ColumnChart({ points, unit }: { points: { label: string; value: number; tick?: string }[]; unit: [string, string] }) {
  const max = Math.max(0, ...points.map((p) => p.value));
  if (max === 0) return null;
  return (
    <div aria-hidden="true" className="mb-3 rounded-card border border-border bg-white p-3">
      <div className="flex h-32 items-end gap-[2px] border-b border-border-control">
        {points.map((p) => (
          <div key={p.label} className="group relative flex h-full min-w-0 flex-1 items-end" title={`${p.label}: ${num.format(p.value)} ${p.value === 1 ? unit[0] : unit[1]}`}>
            <div className="w-full rounded-t-[4px] bg-brand-500 group-hover:bg-brand-700" style={{ height: p.value ? `max(2px, ${(p.value / max) * 100}%)` : 0 }} />
          </div>
        ))}
      </div>
      {/* A tick may be wider than its column (30 or 90 narrow days): it overflows its
          column instead of being cut, anchored inward at either end. */}
      <div className="relative mt-1 flex h-4 gap-[2px] text-[11px] text-muted-strong">
        {points.map((p, i) => (
          <span key={p.label} className="relative min-w-0 flex-1">
            {p.tick ? (
              <span className={`absolute top-0 whitespace-nowrap ${i === 0 ? "left-0" : i === points.length - 1 ? "right-0" : "left-1/2 -translate-x-1/2"}`}>{p.tick}</span>
            ) : null}
          </span>
        ))}
      </div>
      <p className="mt-1 text-[11px] text-muted-strong">Highest: {num.format(max)}</p>
    </div>
  );
}

/** A horizontal share bar inside a table cell (top lists). */
export function ShareBar({ value, max }: { value: number; max: number }) {
  if (!max) return null;
  return (
    <span aria-hidden="true" className="mt-1 block h-1.5 w-full max-w-40 rounded-full bg-bg-alt">
      <span className="block h-1.5 rounded-full bg-brand-500" style={{ width: `${Math.max(2, (value / max) * 100)}%` }} />
    </span>
  );
}
