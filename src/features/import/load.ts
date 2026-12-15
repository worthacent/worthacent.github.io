/**
 * Turns the text of a CSV or JSON import file into rows per entity.
 * - CSV: one entity per file (`--type` is required). Line numbers are file lines.
 * - JSON: an array of records (with `--type`), or an object whose keys are
 *   entities: { "categories": [...], "stores": [...], "coupons": [...], "deals": [...] }.
 *   "Line" is the record number (1-based) inside its list.
 * Refused entities (reviews, verifications, votes, statistics) are errors.
 */
import { CsvError, parseCsv } from "@/features/import/csv";
import { IMPORT_ENTITIES, REFUSED_ENTITIES, jsonRecordToStrings, type ImportEntity } from "@/features/import/rows";

export type LoadedRecord = { line: number; values: Record<string, string> };
export type LoadResult = { ok: true; input: Partial<Record<ImportEntity, LoadedRecord[]>> } | { ok: false; error: string };

export const MAX_FILE_BYTES = 5 * 1024 * 1024;

export function isImportEntity(value: string): value is ImportEntity {
  return (IMPORT_ENTITIES as readonly string[]).includes(value);
}

export function refusedReason(value: string): string | undefined {
  return Object.hasOwn(REFUSED_ENTITIES, value) ? REFUSED_ENTITIES[value] : undefined;
}

export function loadImportText(text: string, format: "csv" | "json", type?: string): LoadResult {
  if (Buffer.byteLength(text, "utf8") > MAX_FILE_BYTES) return { ok: false, error: `the file is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB` };
  if (type !== undefined) {
    const refused = refusedReason(type);
    if (refused) return { ok: false, error: refused };
    if (!isImportEntity(type)) return { ok: false, error: `unknown type "${type}". Use one of: ${IMPORT_ENTITIES.join(", ")}` };
  }

  if (format === "csv") {
    if (!type) return { ok: false, error: "a CSV file needs --type (categories, stores, coupons or deals)" };
    try {
      const { rows } = parseCsv(text);
      return { ok: true, input: { [type]: rows.map((r) => ({ line: r.line, values: r.values })) } };
    } catch (err) {
      if (err instanceof CsvError) return { ok: false, error: err.message };
      throw err;
    }
  }

  let data: unknown;
  try {
    data = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  } catch (err) {
    return { ok: false, error: `invalid JSON: ${err instanceof Error ? err.message : String(err)}` };
  }
  const lists: [ImportEntity, unknown][] = [];
  if (Array.isArray(data)) {
    if (!type) return { ok: false, error: "a JSON array needs --type; or use an object with entity keys" };
    lists.push([type as ImportEntity, data]);
  } else if (data && typeof data === "object") {
    if (type) return { ok: false, error: "--type is only used with CSV files or a JSON array" };
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      if (key === "$schema" || key === "_comment") continue;
      const refused = refusedReason(key);
      if (refused) return { ok: false, error: `"${key}": ${refused}` };
      if (!isImportEntity(key)) return { ok: false, error: `unknown key "${key}". Use: ${IMPORT_ENTITIES.join(", ")}` };
      lists.push([key, value]);
    }
  } else {
    return { ok: false, error: "the JSON file must be an array or an object" };
  }

  const input: Partial<Record<ImportEntity, LoadedRecord[]>> = {};
  for (const [entity, list] of lists) {
    if (!Array.isArray(list)) return { ok: false, error: `"${entity}" must be an array of records` };
    const records: LoadedRecord[] = [];
    for (const [i, rec] of list.entries()) {
      const values = jsonRecordToStrings(rec);
      if (!values) return { ok: false, error: `${entity} record ${i + 1} is not an object` };
      records.push({ line: i + 1, values });
    }
    input[entity] = records;
  }
  return { ok: true, input };
}
