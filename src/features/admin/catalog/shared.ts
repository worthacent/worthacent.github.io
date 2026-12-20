import "server-only";
import { ObjectId } from "mongodb";
import type { FormState } from "@/features/accounts/form-state";
import type { FieldError } from "@/features/import/rows";
import { PUBLICATION_STATUSES } from "@/lib/db/model-helpers";
import { dateToLocalInput, localInputToDate } from "@/lib/time/zoned";

/**
 * Shared pieces of the catalog admin (Phase 8B, D-078). The forms use the
 * import's column names (D-045), so a record typed into the admin and a row in
 * a CSV pass exactly the same rules (features/import/rows.ts).
 */

/** Statuses staff can set in the catalog forms (the import's three). */
export const ADMIN_STATUSES = ["published", "draft", "disabled"] as const;
export type AdminStatus = (typeof ADMIN_STATUSES)[number];
export const STATUS_LABELS: Record<(typeof PUBLICATION_STATUSES)[number], string> = {
  published: "Published",
  draft: "Draft",
  disabled: "Disabled",
  pending_review: "Pending review",
  rejected: "Rejected",
};

export const PAGE_SIZE = 50;

/** Offer list filters (coupons and deals). */
export const OFFER_STATUS_FILTER = PUBLICATION_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] }));
export const OFFER_STATE_FILTER = [
  { value: "active", label: "Running now" },
  { value: "scheduled", label: "Not started" },
  { value: "expired", label: "Expired" },
];
export const CONFLICT_MESSAGE = "Someone else changed this record while you were editing. Reload the page to see the latest version, then make your change again.";

/** Fields whose form value is a list: checkboxes (several values) or one value per line (textareas). */
export type ListFields = { checkboxes?: readonly string[]; lines?: readonly string[] };

/**
 * FormData → the string record the import parsers read. Lists are joined
 * with "|" (the import's separator); a "|" typed inside a value is refused by
 * the parsers' own rules, because it would split the value.
 */
export function formRecord(fd: FormData, keys: readonly string[], lists: ListFields = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of keys) {
    if (lists.checkboxes?.includes(key)) {
      out[key] = fd.getAll(key).map(String).map((v) => v.trim()).filter(Boolean).join("|");
    } else if (lists.lines?.includes(key)) {
      out[key] = String(fd.get(key) ?? "")
        .split(/\r?\n/)
        .map((v) => v.trim())
        .filter(Boolean)
        .join("|");
    } else {
      const v = fd.get(key);
      out[key] = typeof v === "string" ? v : "";
    }
  }
  return out;
}

/** The values echoed back after an error (never passwords). Lists come back as arrays. */
export function echo(fd: FormData, keys: readonly string[], lists: ListFields = {}): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const key of keys) {
    if (lists.checkboxes?.includes(key)) out[key] = fd.getAll(key).map(String);
    else {
      const v = fd.get(key);
      out[key] = typeof v === "string" ? v : "";
    }
  }
  return out;
}

/**
 * `datetime-local` values (site time zone) → ISO 8601 for the import parser.
 * Returns field errors for values that are not a real local time.
 */
export function localDatesToIso(record: Record<string, string>, keys: readonly string[]): FieldError[] {
  const errors: FieldError[] = [];
  for (const key of keys) {
    const raw = record[key]?.trim();
    if (!raw) continue;
    const d = localInputToDate(raw);
    if (!d) errors.push({ field: key, message: "must be a valid date and time" });
    else record[key] = d.toISOString();
  }
  return errors;
}

export function localInput(date: Date | undefined): string {
  return date ? dateToLocalInput(date) : "";
}

/** Readable field messages: "expires_at is already in the past" → "Expires is already in the past." */
export function fieldErrors(errors: FieldError[], labels: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of errors) {
    if (out[e.field]) continue;
    const label = labels[e.field] ?? e.field;
    // Parser messages name import columns ("starts_at"); show the form's labels instead.
    const named = e.message.replace(/\b[a-z]+(?:_[a-z]+)+\b|\b(?:code|slug|status|title)\b/g, (c) => (labels[c] ? `"${labels[c]}"` : c));
    const message = /^(?:is|must|at most|each|contains|host)\b/.test(named) ? `${label} ${named}` : named.charAt(0).toUpperCase() + named.slice(1);
    out[e.field] = message.endsWith(".") ? message : `${message}.`;
  }
  return out;
}

export function invalid(fd: FormData, keys: readonly string[], errors: Record<string, string>, lists: ListFields = {}): FormState {
  return { status: "error", fieldErrors: errors, values: echo(fd, keys, lists) };
}

/** SEO block (title ≤ 70, description ≤ 170, optional noindex). Absent when every part is empty. */
export function parseSeo(fd: FormData): { seo?: { title?: string; description?: string; noindex?: boolean }; errors: FieldError[] } {
  const title = String(fd.get("seo_title") ?? "").trim();
  const description = String(fd.get("seo_description") ?? "").trim();
  const noindex = fd.get("seo_noindex") === "on";
  const errors: FieldError[] = [];
  if (title.length > 70) errors.push({ field: "seo_title", message: "must be at most 70 characters" });
  if (description.length > 170) errors.push({ field: "seo_description", message: "must be at most 170 characters" });
  if (/\p{Cc}/u.test(title + description)) errors.push({ field: "seo_title", message: "contains control characters" });
  if (!title && !description && !noindex) return { errors };
  return { seo: { ...(title ? { title } : {}), ...(description ? { description } : {}), ...(noindex ? { noindex: true } : {}) }, errors };
}

/** The `updated_at` hidden field: the version the editor loaded (optimistic concurrency). */
export function expectedVersion(fd: FormData): Date | null {
  const raw = String(fd.get("updated_at") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(raw)) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Values safe for an audit entry: ids and dates as strings. Never coupon codes. */
function auditValue(v: unknown): unknown {
  if (v instanceof ObjectId) return v.toHexString();
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return v.map(auditValue);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, auditValue(x)]));
  return v;
}

const NEVER_LOGGED = new Set(["code", "codeNormalized"]);

/** The fields that differ, as audit before/after objects. Coupon codes appear only as "changed". */
export function diff(before: Record<string, unknown> | null, after: Record<string, unknown>, keys: readonly string[]): { before: Record<string, unknown>; after: Record<string, unknown>; changed: string[] } {
  const b: Record<string, unknown> = {};
  const a: Record<string, unknown> = {};
  const changed: string[] = [];
  for (const k of keys) {
    const x = auditValue(before?.[k]);
    const y = auditValue(after[k]);
    if (JSON.stringify(x) === JSON.stringify(y)) continue;
    changed.push(k);
    if (NEVER_LOGGED.has(k)) {
      if (k === "code") a.code = "[changed, not logged]";
      continue;
    }
    if (x !== undefined) b[k] = x;
    if (y !== undefined) a[k] = y;
  }
  return { before: b, after: a, changed };
}

/** Removes keys whose value is undefined, so optional fields cleared in a form are not stored. */
export function compact<T extends Record<string, unknown>>(doc: T): T {
  for (const k of Object.keys(doc)) if (doc[k] === undefined) delete doc[k];
  return doc;
}

export function parsePage(raw: string | string[] | undefined): number {
  const s = Array.isArray(raw) ? raw[0] : raw;
  const n = s && /^\d{1,4}$/.test(s) ? Number(s) : 1;
  return Math.max(1, n);
}

export function oneParam(raw: string | string[] | undefined, max = 100): string {
  const s = Array.isArray(raw) ? raw[0] : raw;
  return (s ?? "").trim().slice(0, max);
}
