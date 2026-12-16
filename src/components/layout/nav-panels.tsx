"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { entityHref, DIRECTORY_LETTERS, isRouteShown, letterA11yLabel, letterLabel, routeHref, type NavOptions } from "@/config/navigation";
import { directoryBucket } from "@/lib/text";
import { formatShoppingDate, upcomingShoppingDates, usToday } from "@/features/holidays/calendar";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/skeleton";
import type { NavCategory, NavHoliday, NavStore } from "./types";

const panelLink = "block truncate rounded-sm py-1.5 text-sm text-muted-strong hover:text-brand-700 hover:underline";

/**
 * Stores mega-panel: A–Z + "#" letter tabs and the published stores for the
 * selected letter (layout reference: COMPETITOR_ANALYSIS §12.2, D21).
 * Real data comes from /api/nav/stores/; the dev showcase passes `sampleStores`.
 */
export function StoresPanel({ sampleStores, nav }: { sampleStores?: NavStore[]; nav: NavOptions }) {
  const [letter, setLetter] = useState<string>("a");
  // Loaded letters (also the cache); "error" marks a failed load that can be retried.
  const [loaded, setLoaded] = useState<Record<string, NavStore[] | "error">>({});
  const tabsRef = useRef<HTMLDivElement>(null);
  const id = useId();

  const sampleForLetter = useMemo(
    () => (sampleStores ? sampleStores.filter((s) => directoryBucket(s.name) === letter) : null),
    [sampleStores, letter],
  );
  const entry = sampleForLetter ?? loaded[letter];
  const failed = entry === "error";
  const stores = entry === undefined || entry === "error" ? null : entry;
  const needsFetch = !sampleStores && loaded[letter] === undefined;

  useEffect(() => {
    if (!needsFetch) return;
    const controller = new AbortController();
    fetch(`/api/nav/stores/?letter=${encodeURIComponent(letter)}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { results: NavStore[] }) => setLoaded((m) => ({ ...m, [letter]: data.results })))
      .catch((err: unknown) => {
        if ((err as Error).name !== "AbortError") setLoaded((m) => ({ ...m, [letter]: "error" }));
      });
    return () => controller.abort();
  }, [letter, needsFetch]);

  // Tabs: Left/Right/Home/End move between letters and select them (APG tabs, automatic activation).
  const onTabsKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = DIRECTORY_LETTERS.indexOf(letter as (typeof DIRECTORY_LETTERS)[number]);
    const last = DIRECTORY_LETTERS.length - 1;
    const next =
      e.key === "ArrowRight" ? (i + 1) % (last + 1) : e.key === "ArrowLeft" ? (i - 1 + last + 1) % (last + 1) : e.key === "Home" ? 0 : e.key === "End" ? last : -1;
    if (next < 0) return;
    e.preventDefault();
    setLetter(DIRECTORY_LETTERS[next]);
    tabsRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };

  const showStoreLinks = isRouteShown("store", nav);
  const letterPage = isRouteShown("storesLetter", nav);
  const allStoresPage = isRouteShown("stores", nav);

  return (
    <div className="p-4 sm:p-5">
      <div
        ref={tabsRef}
        role="tablist"
        aria-label="Stores by first letter"
        data-arrow-keys="self"
        onKeyDown={onTabsKeyDown}
        className="flex flex-wrap gap-0.5 border-b border-border pb-3"
      >
        {DIRECTORY_LETTERS.map((l) => (
          <button
            key={l}
            type="button"
            role="tab"
            id={`${id}-tab-${l}`}
            aria-label={letterA11yLabel(l)}
            aria-selected={letter === l}
            aria-controls={`${id}-tabpanel`}
            tabIndex={letter === l ? 0 : -1}
            onClick={() => setLetter(l)}
            className={cn(
              "inline-flex size-9 items-center justify-center rounded-control text-sm font-medium",
              letter === l ? "bg-brand-50 text-brand-700 ring-1 ring-brand-700/40" : "text-heading hover:bg-bg-alt",
            )}
          >
            {letterLabel(l)}
          </button>
        ))}
      </div>
      <div id={`${id}-tabpanel`} role="tabpanel" aria-labelledby={`${id}-tab-${letter}`} className="pt-3">
        {failed ? (
          <p className="py-4 text-sm text-danger-fg">
            Stores could not be loaded.{" "}
            <button
              type="button"
              className="font-medium underline underline-offset-2"
              onClick={() =>
                setLoaded((m) => {
                  const rest = { ...m };
                  delete rest[letter];
                  return rest;
                })
              }
            >
              Try again
            </button>
          </p>
        ) : stores === null ? (
          <div className="grid grid-cols-2 gap-x-6 gap-y-3 py-2 md:grid-cols-4 xl:grid-cols-6" role="status">
            <span className="sr-only">Loading stores</span>
            {Array.from({ length: 12 }, (_, i) => (
              <Skeleton key={i} className="h-4" />
            ))}
          </div>
        ) : stores.length === 0 ? (
          <p className="py-4 text-sm text-muted-strong">No published stores under “{letterLabel(letter)}” yet.</p>
        ) : (
          <ul className="grid max-h-72 grid-cols-2 gap-x-6 overflow-y-auto md:grid-cols-4 xl:grid-cols-6">
            {stores.map((s) => (
              <li key={s.slug} className="min-w-0">
                {showStoreLinks ? (
                  <Link href={entityHref("store", { slug: s.slug }, sampleStores ? nav : {})} title={s.name} className={panelLink}>
                    {s.name}
                  </Link>
                ) : (
                  <span className="block truncate py-1.5 text-sm text-muted-strong">{s.name}</span>
                )}
              </li>
            ))}
          </ul>
        )}
        {letterPage || allStoresPage ? (
          <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-border pt-3">
            {letterPage ? (
              <Link
                href={routeHref("storesLetter", { letter })}
                className="inline-flex min-h-9 items-center text-sm font-medium text-brand-700 underline-offset-2 hover:underline"
              >
                All stores starting with “{letterLabel(letter)}”
              </Link>
            ) : null}
            {allStoresPage ? (
              <Link
                href={routeHref("stores")}
                className="ml-auto inline-flex min-h-9 items-center gap-1 text-sm font-medium text-brand-700 underline-offset-2 hover:underline"
              >
                View all stores
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Categories mega-panel: parent categories with up to 4 subcategories each (D20).
 * Real data comes from /api/nav/categories/ (published records only, D-058);
 * the dev showcase passes `categories`.
 */
export function CategoriesPanel({ categories: given, nav }: { categories?: NavCategory[]; nav: NavOptions }) {
  const allPage = isRouteShown("categories", nav);
  const [loaded, setLoaded] = useState<NavCategory[] | "error" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const needsFetch = given === undefined && loaded === null;

  useEffect(() => {
    if (!needsFetch) return;
    const controller = new AbortController();
    fetch("/api/nav/categories/", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { results: NavCategory[] }) => setLoaded(data.results))
      .catch((err: unknown) => {
        if ((err as Error).name !== "AbortError") setLoaded("error");
      });
    return () => controller.abort();
  }, [needsFetch, attempt]);

  const categories = given ?? (loaded === "error" ? null : loaded);
  return (
    <div className="p-4 sm:p-5">
      {given === undefined && loaded === "error" ? (
        <p className="py-2 text-sm text-danger-fg">
          Categories could not be loaded.{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => {
              setLoaded(null);
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </button>
        </p>
      ) : categories === null ? (
        <div className="grid grid-cols-2 gap-x-6 gap-y-3 py-2 md:grid-cols-3 xl:grid-cols-4" role="status">
          <span className="sr-only">Loading categories</span>
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-4" />
          ))}
        </div>
      ) : categories.length === 0 ? (
        <p className="py-2 text-sm text-muted-strong">No categories published yet.</p>
      ) : (
        <ul className="grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-3 xl:grid-cols-4">
          {categories.map((c) => (
            <li key={c.slug} className="min-w-0">
              <Link
                href={entityHref("category", { slug: c.slug }, given ? nav : {})}
                className="block truncate rounded-sm text-sm font-semibold text-heading hover:text-brand-700 hover:underline"
              >
                {c.name}
              </Link>
              {c.children.length > 0 ? (
                <ul className="mt-1">
                  {c.children.slice(0, 4).map((child) => (
                    <li key={child.slug}>
                      <Link
                        href={entityHref("subcategory", { slug: c.slug, subcategory: child.slug }, given ? nav : {})}
                        title={child.name}
                        className={panelLink}
                      >
                        {child.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {allPage ? (
        <Link
          href={routeHref("categories")}
          className="mt-4 inline-block text-sm font-medium text-brand-700 underline-offset-2 hover:underline"
        >
          All categories
        </Link>
      ) : null}
    </div>
  );
}

const noSubscription = () => () => {};
const browserToday = () => usToday(new Date());
const serverToday = () => "";

/** The next upcoming US holidays and shopping days from the calculated calendar (features/holidays/calendar.ts). */
export function upcomingNavHolidays(now: Date, count = 8): NavHoliday[] {
  return upcomingShoppingDates(now, count).map((h) => ({ name: h.name, slug: h.slug, when: formatShoppingDate(h.date, now) }));
}

/**
 * Holidays: the next US holidays and shopping days, in date order (D27, §13.2, D-058).
 * Without a `holidays` prop the list is calculated after mount from the
 * browser clock (in US Eastern time), so the server and client markup match.
 */
export function HolidaysPanel({ holidays: given, nav }: { holidays?: NavHoliday[]; nav: NavOptions }) {
  const allPage = isRouteShown("holidays", nav);
  // "" on the server and during hydration; the US Eastern date afterwards.
  const today = useSyncExternalStore(noSubscription, browserToday, serverToday);
  const computed = useMemo(() => (given === undefined && today ? upcomingNavHolidays(new Date()) : null), [given, today]);
  const holidays = given ?? computed;
  return (
    <div className="w-72 p-2">
      {holidays === null ? (
        <div className="space-y-3 px-3 py-2" role="status">
          <span className="sr-only">Loading holidays</span>
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-4" />
          ))}
        </div>
      ) : holidays.length === 0 ? (
        <p className="px-3 py-2 text-sm text-muted-strong">No seasonal pages published yet.</p>
      ) : (
        <ul>
          {holidays.map((h) => (
            <li key={h.slug}>
              <Link
                href={routeHref("holiday", { slug: h.slug })}
                className="flex min-h-11 items-center justify-between gap-3 rounded-control px-3 text-sm text-heading hover:bg-bg-alt hover:text-brand-700"
              >
                <span className="truncate">{h.name}</span>
                {h.when ? <span className="shrink-0 text-xs text-muted tabular-nums">{h.when}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {allPage ? (
        <Link
          href={routeHref("holidays")}
          className="mt-1 flex min-h-11 items-center border-t border-border px-3 text-sm font-medium text-brand-700"
        >
          All holidays
        </Link>
      ) : null}
    </div>
  );
}
