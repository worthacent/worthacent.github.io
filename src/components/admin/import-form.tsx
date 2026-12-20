"use client";

import { startTransition, useActionState, useId, type FormEvent } from "react";
import { importAction } from "@/features/admin/import/actions";
import type { ImportEntityName, ImportReport, ImportState } from "@/features/admin/import/report";
import { FormMessage, PasswordField, useFocusOnResult, useFormRefs } from "@/components/account/form-kit";
import { Button } from "@/components/ui/button";
import { Checkbox, FormField } from "@/components/ui/form";
import { SelectField, type Values } from "./catalog-forms";

/**
 * Browser import (Phase 8D, D-080). The form is submitted by hand (not through
 * the form's `action`), so React does not clear the chosen file after a dry
 * run and the same file can be committed.
 */

const ENTITY_LABELS: Record<ImportEntityName, string> = { categories: "Categories", stores: "Stores", coupons: "Coupons", deals: "Deals" };
const TYPE_OPTIONS = (Object.keys(ENTITY_LABELS) as ImportEntityName[]).map((e) => ({ value: e, label: ENTITY_LABELS[e] }));
const INITIAL: ImportState = { status: "idle" };

function Report({ report }: { report: ImportReport }) {
  const entities = (Object.keys(report.counts) as ImportEntityName[]).filter((e) => {
    const c = report.counts[e];
    return c.create + c.update + c.unchanged + c.skip > 0;
  });
  return (
    <section aria-labelledby="import-report" className="flex min-w-0 flex-col gap-4 rounded-card border border-border bg-white p-4 sm:p-5" data-testid="import-report">
      <h2 id="import-report" className="text-h3">
        {report.committed ? "Import result" : "Dry run report"}
      </h2>
      <p className="text-sm text-muted-strong">
        {report.fileName} · {report.update ? "existing records are updated" : "existing records are skipped"}
      </p>
      {entities.length ? (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Counts per record type">
          <table className="w-full min-w-[28rem] text-left text-sm">
            <caption className="sr-only">What the import {report.committed ? "did" : "would do"}</caption>
            <thead className="border-b border-border text-muted-strong">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Type
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Create
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Update
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Unchanged
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Skip
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {entities.map((e) => (
                <tr key={e}>
                  <th scope="row" className="py-2 pr-4 font-medium">
                    {ENTITY_LABELS[e]}
                  </th>
                  <td className="py-2 pr-4">{report.counts[e].create}</td>
                  <td className="py-2 pr-4">{report.counts[e].update}</td>
                  <td className="py-2 pr-4">{report.counts[e].unchanged}</td>
                  <td className="py-2 pr-4">{report.counts[e].skip}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-strong">The file has no rows.</p>
      )}
      <IssueList title="Errors" issues={report.errors} total={report.errorCount} tone="text-danger-fg" />
      <IssueList title="Warnings" issues={report.warnings} total={report.warningCount} tone="text-featured-fg" />
    </section>
  );
}

function IssueList({ title, issues, total, tone }: { title: string; issues: ImportReport["errors"]; total: number; tone: string }) {
  if (!total) return null;
  return (
    <div>
      <h3 className={`text-sm font-semibold ${tone}`}>
        {title} ({total})
      </h3>
      <ul className="mt-1 flex max-h-96 flex-col gap-1 overflow-y-auto text-sm">
        {issues.map((i, n) => (
          // Issues have no id; the position in the server's list is stable for one report.
          // eslint-disable-next-line @eslint-react/no-array-index-key
          <li key={n} className="break-words">
            {ENTITY_LABELS[i.entity]}
            {i.line ? `, line ${i.line}` : ""}
            {i.field ? ` (${i.field})` : ""}: {i.message}
          </li>
        ))}
      </ul>
      {total > issues.length ? <p className="mt-1 text-sm text-muted-strong">Showing the first {issues.length}.</p> : null}
    </div>
  );
}

export function ImportForm({ canCommit, maxMb }: { canCommit: boolean; maxMb: number }) {
  const [state, run, pending] = useActionState(importAction, INITIAL);
  const { formRef, messageRef } = useFormRefs();
  useFocusOnResult(state, formRef, messageRef);
  const fileId = `f-file-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const report = state.report;
  const writes = report ? Object.values(report.counts).reduce((n, c) => n + c.create + c.update, 0) : 0;
  const showCommit = canCommit && report && report.ok && writes > 0 && !report.committed;
  const initial: Values = { type: "stores", update: "" };
  const echoed = state.values ?? {};
  const update = (typeof echoed.update === "string" ? echoed.update : initial.update) === "true";

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const fd = new FormData(e.currentTarget, submitter instanceof HTMLButtonElement ? submitter : null);
    startTransition(() => run(fd));
  };

  return (
    <div className="flex flex-col gap-5">
      <form ref={formRef} onSubmit={submit} noValidate className="flex flex-col gap-5" data-testid="import-form" aria-busy={pending || undefined}>
        <FormMessage state={state} messageRef={messageRef} />
        <div className="flex flex-col gap-5 rounded-card border border-border bg-white p-4 sm:p-5">
          <FormField id={fileId} label="File" required hint={`A .csv or .json file in the import format, up to ${maxMb} MB.`} error={state.fieldErrors?.file}>
            {(a11y) => (
              <input
                {...a11y}
                type="file"
                name="file"
                accept=".csv,.json,text/csv,application/json"
                className="block w-full text-sm file:mr-3 file:min-h-11 file:rounded-control file:border file:border-border file:bg-bg-alt file:px-3 file:font-medium"
              />
            )}
          </FormField>
          <SelectField name="type" label="A CSV file contains" options={TYPE_OPTIONS} hint="Ignored for JSON files, which name their record types." state={state} initial={initial} />
          <Checkbox key={`update-${state.status}-${update}`} name="update" value="true" defaultChecked={update} label="Update existing records" hint="Without this, rows for records that already exist are skipped. Updates change only the filled-in columns." />
          {report ? (
            <>
              <input type="hidden" name="reviewed_hash" value={report.hash} />
              <input type="hidden" name="reviewed_plan" value={report.fingerprint} />
            </>
          ) : null}
          <div>
            <Button type="submit" name="decision" value="dry_run" variant={showCommit ? "outline" : "primary"} size="lg" loading={pending} className="w-full sm:w-auto">
              Run a dry run
            </Button>
          </div>
        </div>

        {showCommit ? (
          <div className="flex flex-col gap-4 rounded-card border border-border bg-white p-4 sm:p-5" data-testid="import-commit">
            <h2 className="text-h3">Commit this import</h2>
            <p className="text-sm text-muted-strong">
              Writes the {writes} change{writes === 1 ? "" : "s"} in the report. The file and options must stay as reviewed. Every change is audited; imported coupons start as “Not verified yet”.
            </p>
            <PasswordField name="password" label="Your password" state={state} autoComplete="current-password" />
            <div>
              <Button type="submit" name="decision" value="commit" size="lg" loading={pending} className="w-full sm:w-auto">
                Commit import
              </Button>
            </div>
          </div>
        ) : null}
      </form>
      {report ? <Report report={report} /> : null}
    </div>
  );
}
