"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  forgotPasswordAction,
  loginAction,
  registerAction,
  resendVerificationAction,
  resetPasswordAction,
  verifyEmailAction,
} from "@/features/accounts/actions";
import { IDLE, type FormState } from "@/features/accounts/form-state";
import { PASSWORD_MIN, passwordProblem } from "@/features/accounts/schemas";
import { Alert } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/form";
import { Spinner } from "@/components/ui/spinner";
import { FormMessage, PasswordField, SubmitButton, TextField, useFocusOnResult, useFormRefs } from "./form-kit";

const link = "font-medium text-brand-700 underline underline-offset-2 hover:text-brand-900";

export function LoginForm({ next }: { next: string }) {
  const [state, action] = useActionState(loginAction, IDLE);
  const { formRef, messageRef } = useFormRefs();
  useFocusOnResult(state, formRef, messageRef);
  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-4">
      <FormMessage state={state} messageRef={messageRef} />
      <input type="hidden" name="next" value={next} />
      <TextField name="email" type="email" label="Email" autoComplete="email" inputMode="email" required state={state} spellCheck={false} autoCapitalize="none" />
      <PasswordField name="password" label="Password" autoComplete="current-password" state={state} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Checkbox name="remember" label="Keep me signed in on this device" defaultChecked />
        <Link href="/forgot-password/" className={`${link} inline-flex min-h-11 items-center text-sm`}>
          Forgot password?
        </Link>
      </div>
      <SubmitButton pendingLabel="Signing in…">Sign in</SubmitButton>
    </form>
  );
}

export function RegisterForm() {
  const [state, action] = useActionState(registerAction, IDLE);
  const { formRef, messageRef } = useFormRefs();
  useFocusOnResult(state, formRef, messageRef);
  if (state.status === "success") {
    return (
      <div ref={messageRef} tabIndex={-1} className="focus:outline-none">
        <Alert tone="success" title="Check your email" live>
          {state.message}
        </Alert>
        <p className="mt-4 text-sm text-muted-strong">
          Didn’t get it? Check your spam folder, or <Link href="/verify-email/" className={link}>request a new link</Link>.
        </p>
      </div>
    );
  }
  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-4">
      <FormMessage state={state} messageRef={messageRef} />
      <TextField name="name" label="Display name" hint="Shown with your reviews and contributions. 2–40 characters." autoComplete="nickname" required state={state} maxLength={40} />
      <TextField name="email" type="email" label="Email" hint="We send a link to confirm it. It is never shown publicly." autoComplete="email" inputMode="email" required state={state} spellCheck={false} autoCapitalize="none" />
      <NewPasswordField state={state} />
      <p className="text-sm text-muted-strong">
        Your contributions are public under your display name and are checked by a moderator before they appear.
      </p>
      <SubmitButton pendingLabel="Creating account…">Create account</SubmitButton>
    </form>
  );
}

/** New-password field with live strength feedback (the server applies the same rules). */
function NewPasswordField({ state, name = "password", label = "Password" }: { state: FormState; name?: string; label?: string }) {
  const [problem, setProblem] = useState<string | undefined>();
  const [touched, setTouched] = useState(false);
  return (
    <div
      onInput={(e) => {
        const t = e.target as HTMLInputElement;
        if (t.name === name) setProblem(passwordProblem(t.value));
      }}
      onBlur={(e) => {
        if ((e.target as HTMLInputElement).name === name) setTouched(true);
      }}
    >
      <PasswordField name={name} label={label} autoComplete="new-password" state={state} hint={`At least ${PASSWORD_MIN} characters. A short sentence works well.`} />
      {touched && problem && !state.fieldErrors?.[name] ? (
        <p className="mt-1.5 text-sm text-danger-fg" aria-live="polite">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(forgotPasswordAction, IDLE);
  const { formRef, messageRef } = useFormRefs();
  useFocusOnResult(state, formRef, messageRef);
  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-4">
      <FormMessage state={state} messageRef={messageRef} successTitle="Check your email" />
      {state.status === "success" ? null : (
        <>
          <TextField name="email" type="email" label="Email" autoComplete="email" inputMode="email" required state={state} spellCheck={false} autoCapitalize="none" />
          <SubmitButton pendingLabel="Sending…">Send reset link</SubmitButton>
        </>
      )}
    </form>
  );
}

/**
 * Reads #token=... from the address bar once, then removes it so it is not
 * kept in the browser history. The server render has no token (undefined).
 */
let captured: { path: string; token: string } | undefined;
function readFragmentToken(): string | null {
  const t = new URLSearchParams(window.location.hash.slice(1)).get("token");
  if (t) {
    captured = { path: window.location.pathname, token: t };
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  }
  // A token belongs to the page it was opened on, never to a later page.
  return captured && captured.path === window.location.pathname ? captured.token : null;
}
function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
function useFragmentToken(): string | null | undefined {
  return useSyncExternalStore(subscribeToHash, readFragmentToken, () => undefined);
}

export function ResetPasswordForm() {
  const token = useFragmentToken();
  const [state, action] = useActionState(resetPasswordAction, IDLE);
  const { formRef, messageRef } = useFormRefs();
  useFocusOnResult(state, formRef, messageRef);
  if (token === undefined) return <Spinner label="Loading" />;
  if (!token) {
    return (
      <Alert tone="warning" title="Open the link from your email">
        This page needs the reset link we emailed you. <Link href="/forgot-password/" className={link}>Request a new link</Link>.
      </Alert>
    );
  }
  if (state.status === "success") {
    return (
      <div ref={messageRef} tabIndex={-1} className="focus:outline-none">
        <Alert tone="success" title="Password changed" live>
          {state.message}
        </Alert>
        <p className="mt-4">
          <Link href="/login/" className={link}>Sign in</Link>
        </p>
      </div>
    );
  }
  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-4">
      <FormMessage state={state} messageRef={messageRef} />
      {state.status === "error" && state.message && !state.fieldErrors ? (
        <p className="text-sm">
          <Link href="/forgot-password/" className={link}>Request a new reset link</Link>
        </p>
      ) : null}
      <input type="hidden" name="token" value={token} />
      <NewPasswordField state={state} label="New password" />
      <PasswordField name="confirm" label="Confirm new password" autoComplete="new-password" state={state} />
      <SubmitButton pendingLabel="Saving…">Change password</SubmitButton>
    </form>
  );
}

export function VerifyEmail() {
  const token = useFragmentToken();
  const [state, action, pending] = useActionState(verifyEmailAction, IDLE);
  const submittedRef = useRef<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    // Confirm automatically, once per link, when the page was opened from the email.
    if (token && submittedRef.current !== token) {
      submittedRef.current = token;
      formRef.current?.requestSubmit();
    }
  }, [token]);
  return (
    <div className="flex flex-col gap-6">
      {token ? (
        <form ref={formRef} action={action} aria-busy={pending}>
          <input type="hidden" name="token" value={token} />
          {state.status === "idle" ? <Spinner label="Confirming your email address" /> : null}
        </form>
      ) : null}
      {state.status === "success" ? (
        <div>
          <Alert tone="success" title="Email confirmed" live>
            {state.message}
          </Alert>
          <p className="mt-4">
            <Link href="/login/" className={link}>Sign in</Link>
          </p>
        </div>
      ) : state.status === "error" ? (
        <Alert tone="error" live>
          {state.message}
        </Alert>
      ) : null}
      {token === null || state.status === "error" ? <ResendVerificationForm /> : null}
    </div>
  );
}

export function ResendVerificationForm() {
  const [state, action] = useActionState(resendVerificationAction, IDLE);
  const { formRef, messageRef } = useFormRefs();
  useFocusOnResult(state, formRef, messageRef);
  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-4">
      <h2 className="text-h3">Send a new confirmation link</h2>
      <FormMessage state={state} messageRef={messageRef} />
      <TextField name="email" type="email" label="Email" autoComplete="email" inputMode="email" required state={state} spellCheck={false} autoCapitalize="none" />
      <SubmitButton variant="outline" pendingLabel="Sending…">Send link</SubmitButton>
    </form>
  );
}
