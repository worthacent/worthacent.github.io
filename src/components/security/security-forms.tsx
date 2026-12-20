"use client";

import { useActionState, useState } from "react";
import {
  confirmTwoFactorSetupAction,
  disableTwoFactorAction,
  regenerateRecoveryCodesAction,
  startTwoFactorSetupAction,
} from "@/features/security/actions";
import { IDLE, type FormState } from "@/features/accounts/form-state";
import type { RecoveryCodesState, SetupStartState } from "@/features/security/state";
import { groupKey } from "@/features/security/totp";
import { FormMessage, PasswordField, SubmitButton, TextField, useFocusOnResult, useFormRefs } from "@/components/account/form-kit";

const link = "font-medium text-brand-700 underline underline-offset-2 hover:text-brand-900";

/**
 * Recovery codes, shown once. They are kept only in this component's memory;
 * reloading the page removes them from the screen for good.
 */
function RecoveryCodes({ codes }: { codes: string[] }) {
  return (
    <div className="rounded-card border border-border bg-bg-alt p-4">
      <h3 className="text-base font-semibold text-heading" id="recovery-codes-title">
        Your recovery codes
      </h3>
      <p className="mt-1 text-sm text-muted-strong">
        Save them somewhere safe, such as a password manager. Each code works once if you lose your authenticator app. They are not shown again after you leave this page.
      </p>
      <ul aria-labelledby="recovery-codes-title" data-testid="recovery-codes" className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm sm:grid-cols-3">
        {codes.map((c) => (
          <li key={c} className="rounded border border-border bg-white px-2 py-1 text-center">
            {c}
          </li>
        ))}
      </ul>
    </div>
  );
}

/*
 * useActionState sends the previous result back to the server with the next
 * submit. Results that hold a setup key or recovery codes must never travel
 * back (or reach a server log), so these wrappers always send an empty state.
 */
const startSetup = (_prev: SetupStartState, fd: FormData) => startTwoFactorSetupAction(IDLE, fd);
const regenerateCodes = (_prev: RecoveryCodesState, fd: FormData) => regenerateRecoveryCodesAction(IDLE, fd);

export function TwoFactorSetup() {
  const [start, startAction] = useActionState<SetupStartState, FormData>(startSetup, IDLE);
  const setup = start.status === "success" ? start.setup : undefined;
  if (!setup) return <SetupPassword state={start} action={startAction} />;
  return <SetupConfirm key={setup.key} setup={setup} />;
}

function SetupPassword({ state, action }: { state: FormState; action: (fd: FormData) => void }) {
  const { formRef, messageRef } = useFormRefs();
  useFocusOnResult(state, formRef, messageRef);
  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-4">
      <FormMessage state={state} messageRef={messageRef} />
      <p className="text-body">
        You need an authenticator app on your phone or computer, for example a password manager with one-time codes. Enter your password to start.
      </p>
      <PasswordField name="password" label="Your password" autoComplete="current-password" state={state} />
      <SubmitButton pendingLabel="Starting…">Start setup</SubmitButton>
    </form>
  );
}

function SetupConfirm({ setup }: { setup: NonNullable<SetupStartState["setup"]> }) {
  // On success the action redirects to the security page, which shows the notice.
  const [state, action] = useActionState(confirmTwoFactorSetupAction, IDLE);
  const { formRef, messageRef } = useFormRefs();
  useFocusOnResult(state, formRef, messageRef);
  return (
    <div className="flex flex-col gap-4">
      <ol className="flex list-decimal flex-col gap-3 pl-5 text-body">
        <li>
          In your authenticator app, add an account and choose to enter a setup key. Use this key (time-based, 6 digits):
          <p className="mt-2 rounded border border-border bg-bg-alt px-3 py-2 font-mono text-base break-all" data-testid="setup-key" aria-label="Setup key">
            {groupKey(setup.key)}
          </p>
          <p className="mt-2 text-sm">
            On a device that has an authenticator app, you can instead{" "}
            <a href={setup.uri} className={link} data-testid="setup-link">
              open the setup link
            </a>
            .
          </p>
        </li>
        <li>
          Save your recovery codes now:
          <div className="mt-2">
            <RecoveryCodes codes={setup.backupCodes} />
          </div>
        </li>
        <li>Enter the 6-digit code the app shows to finish. The codes above start working once this step is done.</li>
      </ol>
      <form ref={formRef} action={action} noValidate className="flex flex-col gap-4">
        <FormMessage state={state} messageRef={messageRef} />
        <TextField
          name="code"
          label="Authentication code"
          autoComplete="one-time-code"
          inputMode="numeric"
          maxLength={7}
          required
          state={state}
          spellCheck={false}
        />
        <SubmitButton pendingLabel="Checking…">Turn on two-factor authentication</SubmitButton>
      </form>
    </div>
  );
}

export function RegenerateRecoveryCodes() {
  const [state, action] = useActionState<RecoveryCodesState, FormData>(regenerateCodes, IDLE);
  const { formRef, messageRef } = useFormRefs();
  useFocusOnResult(state, formRef, messageRef);
  const [formKey, setFormKey] = useState(0);
  return (
    <div className="flex flex-col gap-4">
      <form ref={formRef} key={formKey} action={action} noValidate className="flex flex-col gap-4">
        <FormMessage state={state} messageRef={messageRef} />
        {state.status === "success" && state.backupCodes ? <RecoveryCodes codes={state.backupCodes} /> : null}
        <p className="text-body">Creating new codes makes every old recovery code stop working.</p>
        <PasswordField name="password" label="Your password" autoComplete="current-password" state={state} />
        <SubmitButton variant="secondary" pendingLabel="Creating…">
          Create new recovery codes
        </SubmitButton>
      </form>
      {state.status === "success" ? (
        <button type="button" className={`${link} self-start text-sm`} onClick={() => setFormKey((k) => k + 1)}>
          Hide the codes
        </button>
      ) : null}
    </div>
  );
}

export function DisableTwoFactor() {
  const [state, action] = useActionState(disableTwoFactorAction, IDLE);
  const { formRef, messageRef } = useFormRefs();
  useFocusOnResult(state, formRef, messageRef);
  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-4">
      <FormMessage state={state} messageRef={messageRef} />
      {state.status === "success" ? null : (
        <>
          <p className="text-body">Your role does not require two-factor authentication, so you can turn it off. Other devices will be signed out.</p>
          <PasswordField name="password" label="Your password" autoComplete="current-password" state={state} />
          <SubmitButton variant="danger" pendingLabel="Turning off…">
            Turn off two-factor authentication
          </SubmitButton>
        </>
      )}
    </form>
  );
}
