"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/components/ui/cn";

/**
 * Category filter tabs (WAI-ARIA APG Tabs, MANUAL activation): arrow keys,
 * Home and End move focus between tabs; Enter or Space selects. Every panel is
 * server-rendered (D-052), so switching is instant and needs no request.
 */
export function CategoryTabs({ label, tabs, panels }: { label: string; tabs: { id: string; name: string }[]; panels: ReactNode[] }) {
  const baseId = useId();
  const [selected, setSelected] = useState(0);
  const tabsRef = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const last = tabs.length - 1;
    const next =
      e.key === "ArrowRight" ? (i === last ? 0 : i + 1) : e.key === "ArrowLeft" ? (i === 0 ? last : i - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : -1;
    if (next < 0) return;
    e.preventDefault();
    tabsRef.current[next]?.focus();
  };

  return (
    <div>
      <div className="relative">
        <div role="tablist" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
          {tabs.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                tabsRef.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${baseId}-tab-${i}`}
              aria-selected={i === selected}
              aria-controls={`${baseId}-panel-${i}`}
              tabIndex={i === selected ? 0 : -1}
              onClick={() => setSelected(i)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={cn(
                "inline-flex h-11 shrink-0 items-center rounded-full border px-4 text-sm font-medium whitespace-nowrap transition-colors",
                i === selected ? "border-brand-700 bg-brand-700 text-white" : "border-border bg-white text-heading hover:border-brand-700 hover:text-brand-700",
              )}
            >
              {t.name}
            </button>
          ))}
        </div>
      </div>
      {tabs.map((t, i) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`${baseId}-panel-${i}`}
          aria-labelledby={`${baseId}-tab-${i}`}
          hidden={i !== selected}
          tabIndex={0}
          className="mt-5 rounded-card focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-500"
        >
          {panels[i]}
        </div>
      ))}
    </div>
  );
}
