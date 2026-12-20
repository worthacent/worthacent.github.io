"use client";

import { useActionState, useState } from "react";
import { verifySignInCodeAction } from "@/features/security/actions";
import { IDLE } from "@/features/accounts/form-state";
import { Button } from "@/components/ui/button";
import { FormMessage, SubmitButton, TextField, useFocusOnResult, useFormRefs } from "@/components/account/form-kit";

/** Second sign-in step for accounts with two-factor authentication (D-074). */
export function SignInCodeForm({ next }: { next: string }) {
  const [method, setMethod] = useState<"totp" | "recovery">("totp");
  const [state, action] = useActionState(verifySignInCodeAction, IDLE);
  const { formRef, messageRef } = useFormRefs();
  useFocusOnResult(state, formRef, messageRef);
  return (
    <div className="flex flex-col gap-4">
      <form ref={formRef} action={action} noValidate className="flex flex-col gap-4" key={method}>
        <FormMessage state={state} messageRef={messageRef} />
        <input type="hidden" name="next" value={next} />
        <input type="hidden" name="method" value={method} />
        {method === "totp" ? (
          <TextField
            name="code"
            label="Authentication code"
            hint="The 6-digit code shown in your authenticator app."
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9 ]*"
            maxLength={7}
            required
            state={state}
            spellCheck={false}
          />
        ) : (
          <TextField
            name="code"
            label="Recovery code"
            hint="One of the recovery codes you saved when you set up two-factor authentication. Each code works once."
            autoComplete="off"
            maxLength={13}
            required
            state={state}
            spellCheck={false}
            autoCapitalize="none"
          />
        )}
        <SubmitButton pendingLabel="Checking…">Verify and sign in</SubmitButton>
      </form>
      <Button
        type="button"
        variant="link"
        className="self-start"
        onClick={() => setMethod((m) => (m === "totp" ? "recovery" : "totp"))}
      >
        {method === "totp" ? "Use a recovery code instead" : "Use your authenticator app instead"}
      </Button>
    </div>
  );
}
