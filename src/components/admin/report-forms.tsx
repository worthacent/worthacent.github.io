"use client";

import { rollupStatisticsAction } from "@/features/admin/reports/actions";
import { FormMessage, SubmitButton } from "@/components/account/form-kit";
import { useEditor } from "./catalog-forms";

/** "Update daily statistics now" (Phase 9, D-082). Administrators only; the action checks it. */
export function RollupForm() {
  const { state, run, formRef, messageRef } = useEditor(rollupStatisticsAction);
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-2" data-testid="rollup-form">
      <FormMessage state={state} messageRef={messageRef} />
      <div>
        <SubmitButton variant="secondary" pendingLabel="Updating…">
          Update daily statistics now
        </SubmitButton>
      </div>
    </form>
  );
}
