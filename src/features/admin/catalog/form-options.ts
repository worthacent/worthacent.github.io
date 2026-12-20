import "server-only";
import type { Db } from "mongodb";
import { AUDIENCE_PAGES, AUDIENCES, OCCASION_SLUGS } from "@/features/occasions/model";
import { SHOPPING_DATE_DEFS } from "@/features/holidays/calendar";
import { SUGGESTED_DEAL_LABELS } from "@/features/submissions/schemas";
import { loadCategoryOptions } from "./categories";
import { STATUS_LABELS } from "./shared";
import { loadStoreOptions } from "./stores";

/** Picker options for the catalog editors (Phase 8B). */
export type Option = { value: string; label: string; hint?: string };

export async function categoryOptionsForForm(db: Db): Promise<Option[]> {
  return (await loadCategoryOptions(db)).map((c) => ({
    value: c.ref,
    label: c.parentName ? `${c.parentName} › ${c.name}` : c.name,
    ...(c.status !== "published" ? { hint: STATUS_LABELS[c.status] } : {}),
  }));
}

export async function storeOptionsForForm(db: Db): Promise<Option[]> {
  return (await loadStoreOptions(db)).map((s) => ({ value: s.slug, label: s.status === "published" ? s.name : `${s.name} (${STATUS_LABELS[s.status].toLowerCase()})` }));
}

export function occasionOptions(): Option[] {
  const names = new Map(SHOPPING_DATE_DEFS.map((d) => [d.slug, d.name]));
  return OCCASION_SLUGS.map((slug) => ({ value: slug, label: names.get(slug) ?? slug }));
}

export function audienceOptions(): Option[] {
  return AUDIENCES.map((a) => ({ value: a, label: AUDIENCE_PAGES[a].who.charAt(0).toUpperCase() + AUDIENCE_PAGES[a].who.slice(1) }));
}

/** Staff-only labels first (Hot, Editor's pick, §23), then the community suggestions, then any label already on the deal. */
export function labelOptions(existing: readonly string[] = []): Option[] {
  const base = ["Hot", "Editor's Pick", ...SUGGESTED_DEAL_LABELS];
  return [...new Set([...base, ...existing])].map((l) => ({ value: l, label: l, ...(l === "Hot" || l === "Editor's Pick" ? { hint: "Staff only" } : {}) }));
}
