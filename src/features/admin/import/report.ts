import type { FormState } from "@/features/accounts/form-state";

/** The dry-run / commit report shown in the browser (Phase 8D). Browser-safe types only. */
export type ImportEntityName = "categories" | "stores" | "coupons" | "deals";
export type ImportCounts = Record<ImportEntityName, { create: number; update: number; unchanged: number; skip: number }>;
export type ReportIssue = { entity: ImportEntityName; line: number; field?: string; message: string };

export type ImportReport = {
  fileName: string;
  /** Identifies the reviewed file and options; posted back on commit. */
  hash: string;
  /** Identifies what the plan would do and the versions of the records it touches; posted back on commit. */
  fingerprint: string;
  update: boolean;
  ok: boolean;
  counts: ImportCounts;
  errors: ReportIssue[];
  errorCount: number;
  warnings: ReportIssue[];
  warningCount: number;
  committed?: { created: number; updated: number; skipped: number };
};

export type ImportState = FormState & { report?: ImportReport };
