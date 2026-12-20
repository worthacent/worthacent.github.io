"use client";

import { useId, useState } from "react";
import type { FormState } from "@/features/accounts/form-state";
import { Input, Radio } from "@/components/ui/form";

type Values = Record<string, string | string[]>;

export type MediaOption = { publicId: string; title: string; alt: string; status: string; thumb: string };

/**
 * Chooses a media library item inside another admin form. The radios are the
 * form field (`name`); "None" clears it. Drafts may be chosen: the site shows
 * them only once they are published, and the placeholder until then.
 */
export function MediaPicker({
  name,
  legend,
  hint,
  options,
  state,
  initial,
  emptyHref,
  noneHint = "Use the placeholder.",
}: {
  name: string;
  legend: string;
  hint?: string;
  options: MediaOption[];
  state: FormState;
  initial: Values;
  emptyHref: string;
  /** What "None" means for this record (default: the placeholder). */
  noneHint?: string;
}) {
  const raw = state.status === "error" && state.values ? state.values[name] : initial[name];
  const echoed = typeof raw === "string" ? raw : "";
  const [query, setQuery] = useState("");
  const searchId = `f-${name}-search-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const error = state.fieldErrors?.[name];
  const q = query.trim().toLowerCase();
  const visible = (o: MediaOption) => !q || o.title.toLowerCase().includes(q) || o.alt.toLowerCase().includes(q) || o.publicId.toLowerCase() === q;
  const shown = options.filter(visible).length;
  return (
    <fieldset className="flex flex-col gap-2" data-testid={`media-picker-${name}`} aria-describedby={error ? `${name}-picker-error` : undefined}>
      <legend className="text-sm font-medium text-heading">{legend}</legend>
      {hint ? <p className="text-sm text-muted">{hint}</p> : null}
      {options.length === 0 ? (
        <p className="text-sm text-muted-strong">
          No images for this purpose yet.{" "}
          <a href={emptyHref} className="font-medium text-brand-700 underline underline-offset-2">
            Upload one in the media library
          </a>
          .
        </p>
      ) : (
        <>
          <label htmlFor={searchId} className="sr-only">
            Search {legend.toLowerCase()}
          </label>
          <Input id={searchId} type="search" placeholder="Search by name or description" value={query} onChange={(e) => setQuery(e.currentTarget.value)} className="max-w-sm" />
          <p className="text-xs text-muted-strong" aria-live="polite">
            {shown} of {options.length} shown
          </p>
        </>
      )}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <Radio key={`none-${echoed}`} name={name} value="" defaultChecked={!echoed} label="None" hint={noneHint} className="rounded-control border border-border px-3" />
        {options.map((o) => (
          <label
            key={`${o.publicId}-${echoed}`}
            className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-border px-3 py-2 text-sm has-[:checked]:border-brand-700 has-[:checked]:bg-brand-50 ${visible(o) ? "" : "hidden"}`}
          >
            <input type="radio" name={name} value={o.publicId} defaultChecked={echoed === o.publicId} className="size-5 shrink-0 accent-brand-700" />
            {/* eslint-disable-next-line @next/next/no-img-element -- staff-only preview served by the admin media route */}
            <img src={o.thumb} alt="" width={48} height={48} loading="lazy" className="size-12 shrink-0 rounded border border-border bg-white object-contain" />
            <span className="min-w-0">
              <span className="block truncate font-medium text-heading">{o.title}</span>
              <span className="block text-xs text-muted-strong">{o.status === "published" ? "Published" : "Draft: not shown on the site yet"}</span>
            </span>
          </label>
        ))}
      </div>
      {error ? (
        <p id={`${name}-picker-error`} className="text-sm font-medium text-danger-fg">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
