"use server";

import { createHash } from "node:crypto";
import { ObjectId } from "mongodb";
import { updateTag } from "next/cache";
import { adminAction, auditStaffAction, confirmPassword, type AdminContext } from "@/features/admin/guard";
import { loadImportText, MAX_FILE_BYTES } from "@/features/import/load";
import { applyImport, ImportApplyError, planFingerprint, planImport, type ImportPlan } from "@/features/import/service";
import { IMPORT_ENTITIES } from "@/features/import/rows";
import type { ImportReport, ImportState } from "./report";

/**
 * Browser import (Phase 8D, D-080), the same validated import as the CLI
 * (D-045). A dry run (`import.dry_run`: editors and administrators) only
 * reads the database. Committing (`import.commit`: administrators) needs the
 * password again, the exact file and options that were reviewed (SHA-256 of
 * the bytes), and a fresh plan with the same fingerprint (every planned action
 * and the version of every record it touches); otherwise nothing is written.
 */

const MAX_LISTED = 200;
/** Every public cache that can show catalog records. */
const PUBLIC_TAGS = ["stores", "categories", "coupons", "deals", "home", "directory", "holidays"];

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v.trim() : "";
};

type Loaded = { ok: true; plan: ImportPlan; hash: string; fileName: string; update: boolean } | { ok: false; state: ImportState };

async function load(ctx: AdminContext, fd: FormData): Promise<Loaded> {
  const values = { type: str(fd, "type"), update: str(fd, "update") };
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, state: { status: "error", fieldErrors: { file: "Choose a CSV or JSON file." }, values } };
  if (file.size > MAX_FILE_BYTES) return { ok: false, state: { status: "error", fieldErrors: { file: `The file is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB.` }, values } };
  const name = file.name.slice(0, 120);
  const format = /\.csv$/i.test(name) ? "csv" : /\.json$/i.test(name) ? "json" : null;
  if (!format) return { ok: false, state: { status: "error", fieldErrors: { file: "Use a file ending in .csv or .json." }, values } };
  const type = values.type;
  if (format === "csv" && !(IMPORT_ENTITIES as readonly string[]).includes(type)) {
    return { ok: false, state: { status: "error", fieldErrors: { type: "Choose what the CSV file contains." }, values } };
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, state: { status: "error", fieldErrors: { file: "The file is not UTF-8 text. Save it as UTF-8 and try again." }, values } };
  }
  const loaded = loadImportText(text, format, format === "csv" ? type : undefined);
  if (!loaded.ok) return { ok: false, state: { status: "error", fieldErrors: { file: `The file could not be read: ${loaded.error}.` }, values } };
  const update = values.update === "true";
  const plan = await planImport(ctx.db, loaded.input, { update });
  const hash = createHash("sha256").update(`${format}|${format === "csv" ? type : ""}|${update}|`).update(bytes).digest("hex");
  return { ok: true, plan, hash, fileName: name, update };
}

function report(plan: ImportPlan, hash: string, fileName: string, update: boolean): ImportReport {
  const listed = (issues: ImportPlan["errors"]) => issues.slice(0, MAX_LISTED).map((i) => ({ entity: i.entity, line: i.line, ...(i.field ? { field: i.field } : {}), message: i.message }));
  return {
    fileName,
    hash,
    fingerprint: planFingerprint(plan),
    update,
    ok: plan.ok,
    counts: plan.counts,
    errors: listed(plan.errors),
    errorCount: plan.errors.length,
    warnings: listed(plan.warnings),
    warningCount: plan.warnings.length,
  };
}

const writes = (counts: ImportPlan["counts"]) => IMPORT_ENTITIES.reduce((n, e) => n + counts[e].create + counts[e].update, 0);

const dryRun = adminAction<ImportState>({ permission: "import.dry_run", name: "import.dry_run" }, async (ctx, fd): Promise<ImportState> => {
  const l = await load(ctx, fd);
  if (!l.ok) return l.state;
  const r = report(l.plan, l.hash, l.fileName, l.update);
  return {
    status: l.plan.ok ? "success" : "error",
    message: l.plan.ok
      ? writes(l.plan.counts)
        ? "Dry run complete. Nothing was written. Review the counts below."
        : "Dry run complete. Nothing would change."
      : `The file has ${l.plan.errors.length} error${l.plan.errors.length === 1 ? "" : "s"}. Nothing can be imported until they are fixed.`,
    values: { type: str(fd, "type"), update: str(fd, "update") },
    report: r,
  };
});

const commit = adminAction<ImportState>({ permission: "import.commit", scope: "admin-sensitive", name: "import.commit" }, async (ctx, fd): Promise<ImportState> => {
  const values = { type: str(fd, "type"), update: str(fd, "update") };
  const l = await load(ctx, fd);
  if (!l.ok) return l.state;
  const r = report(l.plan, l.hash, l.fileName, l.update);
  // The report comes back with a wrong password, so the commit panel (and its error) stays on screen.
  const passwordError = await confirmPassword(ctx, fd);
  if (passwordError) return { status: "error", fieldErrors: { password: passwordError }, values, report: r };
  if (str(fd, "reviewed_hash") !== l.hash) {
    return { status: "error", message: "This is not the file and options you reviewed. Run a dry run of it first.", values, report: r };
  }
  if (str(fd, "reviewed_plan") !== r.fingerprint) {
    return { status: "error", message: "The catalog changed since your dry run, so the import would not do exactly what you reviewed. Review the new report and commit again.", values, report: r };
  }
  if (!l.plan.ok) return { status: "error", message: "The file has errors. Nothing was written.", values, report: r };
  if (!writes(l.plan.counts)) return { status: "error", message: "Nothing would change, so nothing was written.", values, report: r };

  const now = new Date();
  try {
    const result = await applyImport(ctx.db, l.plan, { now, actor: new ObjectId(ctx.viewer.userId) });
    await auditStaffAction(
      ctx,
      { action: "import.commit", entity: "import", entityId: l.hash.slice(0, 16), after: { file: l.fileName, update: l.update, created: result.created, updated: result.updated, skipped: result.skipped } },
      now,
    );
    for (const tag of PUBLIC_TAGS) updateTag(tag);
    return {
      status: "success",
      message: `Import committed: ${result.created} created, ${result.updated} updated, ${result.skipped} skipped. Each change is in the audit log.`,
      values: {},
      report: { ...r, committed: { created: result.created, updated: result.updated, skipped: result.skipped } },
    };
  } catch (err) {
    if (err instanceof ImportApplyError) {
      for (const tag of PUBLIC_TAGS) updateTag(tag);
      return { status: "error", message: `The import stopped part-way: ${err.message}. The records written before it are kept and audited. Run a dry run again to see what is left.`, values, report: r };
    }
    throw err;
  }
});

export async function importAction(prev: ImportState, fd: FormData): Promise<ImportState> {
  return fd.get("decision") === "commit" ? commit(prev, fd) : dryRun(prev, fd);
}
