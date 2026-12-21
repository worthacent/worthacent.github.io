"use client";

import { useId } from "react";
import { flagVoteAction, recordVerificationAction, saveVerificationRulesAction } from "@/features/admin/verifications/actions";
import { METHOD_HINTS, METHOD_LABELS, RESULT_LABELS, STAFF_METHODS, VERIFICATION_NOTE_MAX, VOTE_FLAG_REASON_LABELS, VOTE_FLAG_REASONS } from "@/features/admin/verifications/constants";
import type { FormState } from "@/features/accounts/form-state";
import { FormMessage, SubmitButton } from "@/components/account/form-kit";
import { Checkbox, Radio, Select } from "@/components/ui/form";
import { pick, Text, useEditor, type Values } from "./catalog-forms";

/** Verification forms (Phase 8D, D-080). */

function Choice({ name, legend, options, state, initial }: { name: string; legend: string; options: { value: string; label: string; hint?: string }[]; state: FormState; initial: Values }) {
  const value = pick(state, initial, name);
  const error = state.fieldErrors?.[name];
  const errorId = useId();
  return (
    <fieldset aria-describedby={error ? errorId : undefined}>
      <legend className="text-sm font-medium text-heading">
        {legend}
        <span className="text-danger" aria-hidden="true">
          {" "}
          *
        </span>
        <span className="sr-only"> (required)</span>
      </legend>
      <div className="mt-1 grid gap-x-4 sm:grid-cols-2">
        {options.map((o) => (
          <Radio key={`${o.value}-${state.status}-${value}`} name={name} value={o.value} defaultChecked={value === o.value} label={o.label} hint={o.hint} />
        ))}
      </div>
      {error ? (
        <p id={errorId} className="text-sm font-medium text-danger-fg">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

export function RecordVerificationForm({ initial }: { initial: Values }) {
  const { state, run, formRef, messageRef } = useEditor(recordVerificationAction);
  const confirmError = state.fieldErrors?.confirm;
  const confirmed = pick(state, initial, "confirm") === "yes";
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-5" data-testid="verification-form">
      <FormMessage state={state} messageRef={messageRef} />
      <input type="hidden" name="offer_id" value={typeof initial.offer_id === "string" ? initial.offer_id : ""} />
      <Choice name="method" legend="How it was checked" options={STAFF_METHODS.map((m) => ({ value: m, label: METHOD_LABELS[m], hint: METHOD_HINTS[m] }))} state={state} initial={initial} />
      <Choice
        name="result"
        legend="Result"
        options={[
          { value: "success", label: RESULT_LABELS.success },
          { value: "failure", label: RESULT_LABELS.failure },
        ]}
        state={state}
        initial={initial}
      />
      <Text name="verified_at" type="datetime-local" label="When" required hint="Eastern Time. Within the last 365 days." state={state} initial={initial} />
      <Text
        name="note"
        label="Evidence note"
        required
        multiline
        rows={4}
        maxLength={VERIFICATION_NOTE_MAX}
        hint="What you checked and what happened (for example the cart total before and after). For a merchant confirmation, who confirmed it and where the message is kept. Not shown publicly. Do not paste personal data."
        state={state}
        initial={initial}
      />
      <div>
        <Checkbox key={`confirm-${state.status}-${confirmed}`} name="confirm" value="yes" defaultChecked={confirmed} label="This check really happened as described." hint="Records cannot be edited or deleted; a correction is a new record." aria-invalid={confirmError ? true : undefined} />
        {confirmError ? <p className="text-sm font-medium text-danger-fg">{confirmError}</p> : null}
      </div>
      <div>
        <SubmitButton pendingLabel="Recording…">Record verification</SubmitButton>
      </div>
    </form>
  );
}

export function VerificationRulesForm({ initial }: { initial: Values }) {
  const { state, run, formRef, messageRef } = useEditor(saveVerificationRulesAction);
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-5" data-testid="rules-form">
      <FormMessage state={state} messageRef={messageRef} />
      {typeof initial.updated_at === "string" && initial.updated_at ? <input type="hidden" name="updated_at" value={initial.updated_at} /> : null}
      <div className="grid gap-4 sm:grid-cols-3">
        <Text name="stale_after_days" label="Verified status lasts (days)" hint="After this, cards show “Last verified” instead of Verified. 1 to 365." inputMode="numeric" state={state} initial={initial} />
        <Text name="recheck_failed_votes" label="“Did not work” reports before a recheck" hint="Distinct reports since the last check. 1 to 1000." inputMode="numeric" state={state} initial={initial} />
        <Text name="min_records" label="Checks before a success rate is shown" hint="1 to 1000." inputMode="numeric" state={state} initial={initial} />
      </div>
      <div>
        <SubmitButton pendingLabel="Saving…">Save rules</SubmitButton>
      </div>
    </form>
  );
}

/**
 * Sets one community vote aside, or restores it (Phase 9, D-082). One small
 * form per vote; the reason is kept in the audit log.
 */
export function VoteFlagForm({ offerId, voteId, flagged, label }: { offerId: string; voteId: string; flagged: boolean; label: string }) {
  const { state, run, formRef, messageRef } = useEditor(flagVoteAction);
  const selectId = useId();
  const errorId = useId();
  const error = state.fieldErrors?.reason;
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-wrap items-end gap-2" data-testid="vote-flag-form">
      <FormMessage state={state} messageRef={messageRef} />
      <input type="hidden" name="offer_id" value={offerId} />
      <input type="hidden" name="vote_id" value={voteId} />
      <input type="hidden" name="decision" value={flagged ? "restore" : "flag"} />
      {flagged ? null : (
        <div className="flex flex-col gap-1">
          <label htmlFor={selectId} className="text-xs font-medium text-heading">
            Reason<span className="sr-only"> for {label}</span>
          </label>
          <Select id={selectId} name="reason" defaultValue="" aria-invalid={error ? true : undefined} aria-describedby={error ? errorId : undefined}>
            <option value="">Choose…</option>
            {VOTE_FLAG_REASONS.map((r) => (
              <option key={r} value={r}>
                {VOTE_FLAG_REASON_LABELS[r]}
              </option>
            ))}
          </Select>
          {error ? (
            <p id={errorId} className="text-xs font-medium text-danger-fg">
              {error}
            </p>
          ) : null}
        </div>
      )}
      <SubmitButton pendingLabel={flagged ? "Restoring…" : "Setting aside…"} variant="secondary">
        {flagged ? "Restore" : "Set aside"}
        <span className="sr-only"> {label}</span>
      </SubmitButton>
    </form>
  );
}
