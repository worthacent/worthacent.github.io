import "server-only";
import type { Db } from "mongodb";
import { col } from "@/lib/db/collections";
import { COLUMNS, IMPORT_ENTITIES, type ImportEntity } from "@/features/import/rows";
import { loadCategoryOptions } from "@/features/admin/catalog/categories";
import { categoryValues, couponValues, dealValues, storeValues } from "@/features/admin/catalog/values";

/**
 * Catalog CSV exports (Phase 8D, D-080). The columns are the import's columns
 * (D-045), so a file can be read back by the import. Exports hold catalog
 * data only: never users, emails, reviews, votes, clicks or audit entries.
 * A coupon code is included only for a PUBLISHED coupon (§6: codes of
 * unpublished offers are never handed out).
 *
 * Spreadsheet safety: a cell that starts with = + - @, a tab or a carriage
 * return gets a leading apostrophe, so a spreadsheet does not run it as a
 * formula. Such cells must have the apostrophe removed before re-import.
 */

export const EXPORT_ENTITIES = IMPORT_ENTITIES;
export type ExportEntity = ImportEntity;
export const EXPORT_LIMIT = 20_000;

const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function csvLine(values: readonly string[]): string {
  return values.map(csvCell).join(",");
}

type Values = Record<string, string | string[]>;

/** Form values (import column names) → one CSV row in COLUMNS order. */
function row(entity: ExportEntity, v: Values, overrides: Record<string, string> = {}): string {
  return csvLine(
    COLUMNS[entity].map((c) => {
      if (c.name in overrides) return overrides[c.name]!;
      const x = v[c.name];
      if (Array.isArray(x)) return x.join("|");
      // Line-per-value fields (aliases) use the import's "|" separator.
      return c.name === "aliases" ? (x ?? "").split("\n").filter(Boolean).join("|") : (x ?? "");
    }),
  );
}

const iso = (d: Date | undefined) => (d ? d.toISOString() : "");

/** The whole CSV file (header and rows, CRLF line endings, UTF-8 with BOM for spreadsheets). */
export async function exportCsv(db: Db, entity: ExportEntity): Promise<{ text: string; rows: number; truncated: boolean }> {
  const header = csvLine(COLUMNS[entity].map((c) => c.name));
  const lines: string[] = [header];
  let count = 0;
  let truncated = false;

  if (entity === "categories") {
    const docs = await col(db, "categories").find({}).sort({ parentId: 1, order: 1, name: 1 }).limit(EXPORT_LIMIT + 1).toArray();
    truncated = docs.length > EXPORT_LIMIT;
    const slugById = new Map(docs.map((d) => [d._id.toHexString(), d.slug]));
    for (const d of docs.slice(0, EXPORT_LIMIT)) {
      lines.push(row(entity, categoryValues(d), { parent_slug: d.parentId ? (slugById.get(d.parentId.toHexString()) ?? "") : "" }));
      count++;
    }
  } else if (entity === "stores") {
    const [docs, categories] = await Promise.all([col(db, "stores").find({}).sort({ name: 1 }).limit(EXPORT_LIMIT + 1).toArray(), loadCategoryOptions(db)]);
    truncated = docs.length > EXPORT_LIMIT;
    for (const d of docs.slice(0, EXPORT_LIMIT)) {
      lines.push(row(entity, storeValues(d, categories)));
      count++;
    }
  } else {
    const stores = new Map((await col(db, "stores").find({}, { projection: { slug: 1 } }).limit(EXPORT_LIMIT * 2).toArray()).map((s) => [s._id.toHexString(), s.slug]));
    if (entity === "coupons") {
      const docs = await col(db, "coupons").find({}).sort({ createdAt: 1, _id: 1 }).limit(EXPORT_LIMIT + 1).toArray();
      truncated = docs.length > EXPORT_LIMIT;
      for (const d of docs.slice(0, EXPORT_LIMIT)) {
        const v = couponValues(d, stores.get(d.storeId.toHexString()) ?? "");
        lines.push(
          row(entity, v, {
            offer_id: d.offerId,
            code: d.status === "published" ? (d.code ?? "") : "",
            currency: d.discount?.unit === "amount" ? d.discount.currency : d.minSpend ? d.minSpend.currency : "",
            starts_at: iso(d.startsAt),
            expires_at: iso(d.expiresAt),
          }),
        );
        count++;
      }
    } else {
      const [docs, categories] = await Promise.all([col(db, "deals").find({}).sort({ createdAt: 1, _id: 1 }).limit(EXPORT_LIMIT + 1).toArray(), loadCategoryOptions(db)]);
      truncated = docs.length > EXPORT_LIMIT;
      for (const d of docs.slice(0, EXPORT_LIMIT)) {
        const v = dealValues(d, stores.get(d.storeId.toHexString()) ?? "", categories);
        const urlImage = d.images.find((i) => i.url);
        lines.push(
          row(entity, v, {
            currency: d.price ? d.price.currency : "",
            // Only an image URL can be imported; a media-library image is not exported as a URL.
            image_url: urlImage?.url ?? "",
            image_alt: urlImage?.alt ?? "",
            starts_at: iso(d.startsAt),
            expires_at: iso(d.expiresAt),
          }),
        );
        count++;
      }
    }
  }
  return { text: `\uFEFF${lines.join("\r\n")}\r\n`, rows: count, truncated };
}
