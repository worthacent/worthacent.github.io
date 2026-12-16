"use client";

import { useActionState, useState } from "react";
import { moderateAction } from "@/features/community/actions";
import { IDLE } from "@/features/accounts/form-state";
import { MODERATION_REASON_MIN } from "@/features/submissions/schemas";
import { Alert } from "@/components/ui/alert";
import { FormMessage, SubmitButton, TextField, useFocusOnResult, useFormRefs } from "@/components/account/form-kit";

export function ModerationDecision({ kind, id, title, ownContent }: { kind: "coupon" | "deal" | "review"; id: string; title: string; ownContent: boolean }) {
  const [state, action] = useActionState(moderateAction, IDLE);
  const [mode, setMode] = useState<"approve" | "reject">("approve");
  const { formRef, messageRef } = useFormRefs();
  useFocusOnResult(state, formRef, messageRef);
  if (ownContent) return <Alert tone="info">This is your own contribution. Another moderator must decide it.</Alert>;
  if (state.status === "success") {
    return (
      <Alert tone="success" live>
        {state.message}
      </Alert>
    );
  }
  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-3">
      <FormMessage state={state} messageRef={messageRef} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="decision" value={mode} />
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">Decision for {title}</legend>
        {(["approve", "reject"] as const).map((m) => (
          <label key={m} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-border-control px-3 text-sm has-checked:border-brand-700 has-checked:bg-brand-50">
            <input type="radio" name={`mode-${id}`} checked={mode === m} onChange={() => setMode(m)} className="size-4 accent-brand-700" />
            {m === "approve" ? "Approve and publish" : "Reject"}
          </label>
        ))}
      </fieldset>
      {mode === "reject" ? (
        <TextField name="reason" label="Reason for the submitter" required multiline rows={2} maxLength={2000} hint={`Shown to the submitter. At least ${MODERATION_REASON_MIN} characters.`} state={state} id={`reason-${id}`} />
      ) : null}
      <SubmitButton variant={mode === "reject" ? "danger" : "primary"} pendingLabel="Saving…">
        {mode === "reject" ? "Reject" : "Approve"}
        <span className="sr-only">: {title}</span>
      </SubmitButton>
    </form>
  );
}
