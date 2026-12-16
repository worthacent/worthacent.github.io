"use client";

import { ArrowRight, CornerDownLeft, Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { entityHref, isRouteShown, routeHref } from "@/config/navigation";
import { buildStoreSearchKeys, normalizeSearchText } from "@/lib/text";
import { cn } from "@/components/ui/cn";
import { MerchantLogo } from "@/components/ui/merchant-logo";
import type { NavStore } from "./types";

const MAX_QUERY = 64;
const DEBOUNCE_MS = 200;

type Status = "idle" | "loading" | "done" | "error";

/** Bold the part of the name that matches the query (WEP-style, COMPETITOR_ANALYSIS §12.3). */
function Highlighted({ text, query }: { text: string; query: string }) {
  const index = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (index < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <strong className="font-semibold text-heading">{text.slice(index, index + query.length)}</strong>
      {text.slice(index + query.length)}
    </>
  );
}

function sampleSearch(stores: NavStore[], query: string): NavStore[] {
  const q = normalizeSearchText(query);
  if (!q) return [];
  return stores
    .filter((s) => buildStoreSearchKeys(s.name, [], s.domain ?? undefined).some((k) => k.startsWith(q)))
    .slice(0, 8);
}

/**
 * Store search with suggestions (WAI-ARIA 1.2 combobox with listbox popup).
 * - Suggestions: published stores by prefix (Phase 1 search, D-034), max 8.
 * - Keys: ArrowDown/ArrowUp move, Enter opens the highlighted store (or the
 *   search page once it exists), Esc closes the list, then clears the field.
 * - The result count / no-results message is announced politely.
 * `sampleStores` is passed ONLY by the development showcase.
 */
export function SearchCombobox({
  variant = "desktop",
  includePlanned = false,
  sampleStores,
  autoFocus = false,
  onNavigate,
  onClose,
  className,
}: {
  /** "hero": the large homepage search with a Find Codes button (Phase 3). */
  variant?: "desktop" | "mobile" | "hero";
  includePlanned?: boolean;
  sampleStores?: NavStore[];
  autoFocus?: boolean;
  onNavigate?: () => void;
  /** Mobile variant only: renders a ✕ button that closes the full-screen search. */
  onClose?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const baseId = useId();
  const listboxId = `${baseId}-listbox`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [query, setQuery] = useState("");
  // Last server response, keyed by the query it answers; loading = no answer for the current query yet.
  const [fetched, setFetched] = useState<{ q: string; results: NavStore[]; error: boolean } | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const sampleResults = useMemo(() => (sampleStores ? sampleSearch(sampleStores, query) : []), [sampleStores, query]);
  const answered = fetched?.q === query ? fetched : null;
  const status: Status = !query ? "idle" : sampleStores ? "done" : !answered ? "loading" : answered.error ? "error" : "done";
  const results = useMemo(
    () => (!query ? [] : sampleStores ? sampleResults : (answered?.results ?? [])),
    [query, sampleStores, sampleResults, answered],
  );

  const searchPage = isRouteShown("search", { includePlanned });
  const options = useMemo(() => {
    const list: { key: string; href: string; store?: NavStore }[] = results.map((s) => ({
      key: `store-${s.slug}`,
      // Sample stores (previews) open the store preview; real results open real store pages.
      href: entityHref("store", { slug: s.slug }, { includePlanned: includePlanned && sampleStores !== undefined }),
      store: s,
    }));
    if (searchPage && query) list.push({ key: "all", href: `${routeHref("search")}?q=${encodeURIComponent(query)}` });
    return list;
  }, [results, searchPage, query, includePlanned, sampleStores]);

  // Debounce typing into the query that is actually searched.
  useEffect(() => {
    const t = window.setTimeout(() => {
      setQuery(value.trim().slice(0, MAX_QUERY));
      setActive(-1);
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [value]);

  // Fetch suggestions (the showcase filters its samples instead).
  useEffect(() => {
    if (!query || sampleStores) return;
    const controller = new AbortController();
    fetch(`/api/search/stores/?q=${encodeURIComponent(query)}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { results: NavStore[] }) => setFetched({ q: query, results: data.results, error: false }))
      .catch((err: unknown) => {
        if ((err as Error).name !== "AbortError") setFetched({ q: query, results: [], error: true });
      });
    return () => controller.abort();
  }, [query, sampleStores]);

  const mobile = variant === "mobile";
  const hero = variant === "hero";
  // In the full-screen mobile search the results area is always visible.
  const showList = (open || mobile) && query.length > 0 && (status === "done" || status === "error" || status === "loading");

  const go = (href: string) => {
    setOpen(false);
    onNavigate?.();
    router.push(href);
  };

  /** Enter and Find Codes: the highlighted suggestion, else the search page (once it exists), else the top suggestion. */
  const submit = () => {
    const target = options[active] ?? (searchPage && value.trim() ? options.at(-1) : options[0]);
    if (target) go(target.href);
    else setOpen(true);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (options.length === 0) return;
      e.preventDefault();
      setOpen(true);
      const delta = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (i + delta + options.length) % options.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      submit();
    } else if (e.key === "Escape") {
      if (showList) {
        e.preventDefault();
        setOpen(false);
        setActive(-1);
      } else if (value) {
        e.preventDefault();
        setValue("");
      }
    }
  };

  const announcement =
    !query || status === "idle"
      ? ""
      : status === "loading"
        ? "Searching"
        : status === "error"
          ? "Search is unavailable right now"
          : results.length === 0
            ? `No stores match ${query}`
            : `${results.length} ${results.length === 1 ? "store" : "stores"} found`;

  return (
    <form
      role="search"
      aria-label="Stores"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className={cn("relative", mobile && "flex h-full min-h-0 flex-col p-4", className)}
    >
      <div className="flex items-center gap-2">
      <div className="relative min-w-0 flex-1">
        <label htmlFor={`${baseId}-input`} className="sr-only">
          Search stores
        </label>
        <Search aria-hidden="true" className={cn("pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted", hero ? "left-3 size-5 sm:left-4 sm:size-6" : "left-3 size-5")} />
        <input
          ref={inputRef}
          id={`${baseId}-input`}
          type="search"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? `${baseId}-opt-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          maxLength={MAX_QUERY}
          autoFocus={autoFocus}
          placeholder="Search stores"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          onKeyDown={onKeyDown}
          className={cn(
            "w-full rounded-control border border-border-control bg-bg-alt text-base text-body placeholder:text-muted-strong",
            // Room for the clear button only while there is text, so the placeholder is never clipped (320px).
            value ? "pr-11" : "pr-3",
            hero ? "h-14 bg-white pl-10 sm:pl-13 sm:text-lg" : "h-11 pl-10",
            "focus:border-brand-700 focus:bg-white focus:outline-2 focus:outline-offset-0 focus:outline-brand-500",
            "[&::-webkit-search-cancel-button]:appearance-none",
          )}
        />
        {value ? (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setValue("");
              setQuery("");
              inputRef.current?.focus();
            }}
            className="absolute top-1/2 right-1 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-control text-muted hover:bg-neutral-bg hover:text-heading"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        ) : null}
      </div>
      {hero ? (
        <button
          type="submit"
          className="inline-flex h-14 min-w-14 shrink-0 items-center justify-center rounded-control bg-brand-700 px-4 text-base font-semibold text-white hover:bg-brand-900 min-[360px]:px-5 sm:px-7"
        >
          {/* Below 360px the label is visually replaced by an icon; the accessible name stays "Find Codes". */}
          <Search aria-hidden="true" className="size-6 min-[360px]:hidden" />
          <span className="max-[359px]:sr-only">Find Codes</span>
        </button>
      ) : null}
      {mobile && onClose ? (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close search"
          className="inline-flex size-11 shrink-0 items-center justify-center rounded-control text-heading hover:bg-bg-alt"
        >
          <span aria-hidden="true" className="text-2xl leading-none">
            ✕
          </span>
        </button>
      ) : null}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      <div
        hidden={!showList}
        className={cn(
          "bg-white",
          mobile
            ? "mt-3 min-h-0 flex-1 overflow-y-auto"
            : "absolute inset-x-0 top-full z-50 mt-2 max-h-[70vh] overflow-y-auto rounded-card border border-border shadow-float",
        )}
      >
        {status === "loading" && results.length === 0 ? (
          <p className="px-4 py-3 text-sm text-muted">Searching…</p>
        ) : status === "error" ? (
          <p className="px-4 py-3 text-sm text-danger-fg">Search is unavailable right now. Please try again.</p>
        ) : status === "done" && results.length === 0 ? (
          <p className="px-4 py-3 text-sm text-muted-strong">
            No stores match “<span className="font-medium text-heading">{query}</span>”.
          </p>
        ) : null}
        <ul id={listboxId} role="listbox" aria-label="Store suggestions" className={cn(options.length === 0 && "hidden")}>
          {options.map((opt, i) => (
            <li
              key={opt.key}
              id={`${baseId}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => go(opt.href)}
              onMouseMove={() => setActive(i)}
              className={cn(
                "flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2 text-sm",
                i === active ? "bg-brand-50" : "hover:bg-bg-alt",
                !opt.store && "border-t border-border font-medium text-brand-700",
              )}
            >
              {opt.store ? (
                <>
                  <MerchantLogo name={opt.store.name} size={32} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body">
                      <Highlighted text={opt.store.name} query={query} />
                    </span>
                    {opt.store.domain ? <span className="block truncate text-xs text-muted">{opt.store.domain}</span> : null}
                  </span>
                  {i === active ? (
                    <span aria-hidden="true" className="hidden items-center gap-1 rounded border border-brand-700/30 px-1.5 py-0.5 text-xs text-brand-700 sm:inline-flex">
                      Enter <CornerDownLeft className="size-3" />
                    </span>
                  ) : null}
                </>
              ) : (
                <>
                  <span className="flex-1">See all results for “{query}”</span>
                  <ArrowRight aria-hidden="true" className="size-4" />
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
    </form>
  );
}
