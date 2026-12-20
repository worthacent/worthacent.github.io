"use client";

import Link from "next/link";
import { useActionState, useId } from "react";
import { reportReviewAction } from "@/features/community/actions";
import { IDLE } from "@/features/accounts/form-state";
import { REVIEW_REPORT_NOTE_MAX, REVIEW_REPORT_REASON_LABELS, REVIEW_REPORT_REASONS } from "@/features/review-reports/limits";
import { FormMessage, SubmitButton, TextField, useFocusOnResult, useFormRefs } from "@/components/account/form-kit";
import { Alert } from "@/components/ui/alert";
import { Radio } from "@/components/ui/form";

/**
 * "Report this review" (Phase 8C, D-079): a disclosure under each published
 * review. Members only; the server refuses guests with a sign-in message.
 */
const REASONS = REVIEW_REPORT_REASONS.map((value) => ({ value, label: REVIEW_REPORT_REASON_LABELS[value] }));

export function ReportReview({ reviewId, title, loginHref }: { reviewId: string; title: string; loginHref: string }) {
  const [state, action] = useActionState(reportReviewAction, IDLE);
  const { formRef, messageRef } = useFormRefs();
  useFocusOnResult(state, formRef, messageRef);
  const legendId = useId();
  const chosen = state.status === "error" && typeof state.values?.reason === "string" ? state.values.reason : "";
  return (
    <details className="mt-2 text-sm" data-testid="report-review">
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-brand-700 underline underline-offset-2">
        Report<span className="sr-only"> the review “{title}”</span>
      </summary>
      {state.status === "success" ? (
        <Alert tone="success" live className="mt-2">
          {state.message}
        </Alert>
      ) : (
        <form ref={formRef} action={action} noValidate className="mt-2 flex flex-col gap-3 rounded-card border border-border bg-white p-3">
          <FormMessage state={state} messageRef={messageRef} />
          {state.status === "error" && state.message === "Please sign in to continue." ? (
            <p>
              <Link href={loginHref} className="font-medium text-brand-700 underline underline-offset-2">
                Sign in to report this review
              </Link>
            </p>
          ) : null}
          <input type="hidden" name="reviewId" value={reviewId} />
          <fieldset aria-labelledby={legendId}>
            <legend id={legendId} className="font-medium text-heading">
              What is wrong with this review?<span className="text-danger" aria-hidden="true"> *</span>
              <span className="sr-only"> (required)</span>
            </legend>
            {state.fieldErrors?.reason ? <p className="font-medium text-danger-fg">{state.fieldErrors.reason}</p> : null}
            <div className="mt-1 grid gap-x-4 sm:grid-cols-2">
              {REASONS.map((r) => (
                <Radio key={`${r.value}-${state.status}`} name="reason" value={r.value} defaultChecked={chosen === r.value} label={r.label} />
              ))}
            </div>
          </fieldset>
          <TextField name="note" label="Details" multiline rows={2} maxLength={REVIEW_REPORT_NOTE_MAX} hint="Optional, unless you chose Something else. Do not include personal information." state={state} id={`note-${reviewId}`} />
          <div>
            <SubmitButton variant="outline" pendingLabel="Sending…">
              Send report
            </SubmitButton>
          </div>
        </form>
      )}
    </details>
  );
}
