"use client";

import { useActionState, useState } from "react";
import {
  changePasswordAction,
  deleteAccountAction,
  revokeSessionAction,
  signOutEverywhereAction,
  signOutOtherDevicesAction,
  updateProfileAction,
} from "@/features/accounts/actions";
import { IDLE } from "@/features/accounts/form-state";
import { toggleSavedAction } from "@/features/community/actions";
import { Button } from "@/components/ui/button";
import { FormMessage, PasswordField, SubmitButton, TextField, useFocusOnResult, useFormRefs } from "./form-kit";

export function ProfileForm({ name }: { name: string }) {
  const [state, action] = useActionState(updateProfileAction, IDLE);
  const { formRef, messageRef } = useFormRefs();
  useFocusOnResult(state, formRef, messageRef);
  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-4">
      <FormMessage state={state} messageRef={messageRef} />
      <TextField name="name" label="Display name" hint="Shown with your reviews. 2–40 characters." defaultValue={name} required state={state} autoComplete="nickname" maxLength={40} />
      <SubmitButton variant="outline" pendingLabel="Saving…">Save display name</SubmitButton>
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action] = useActionState(changePasswordAction, IDLE);
  const { formRef, messageRef } = useFormRefs();
  useFocusOnResult(state, formRef, messageRef);
  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-4" key={state.status === "success" ? "done" : "form"}>
      <FormMessage state={state} messageRef={messageRef} />
      <PasswordField name="current" label="Current password" autoComplete="current-password" state={state} />
      <PasswordField name="password" label="New password" autoComplete="new-password" state={state} hint="At least 10 characters." />
      <PasswordField name="confirm" label="Confirm new password" autoComplete="new-password" state={state} />
      <SubmitButton variant="outline" pendingLabel="Changing…">Change password</SubmitButton>
    </form>
  );
}

export function RevokeSessionButton({ sessionId, device }: { sessionId: string; device: string }) {
  const [state, action] = useActionState(revokeSessionAction, IDLE);
  if (state.status === "success") return <p className="text-sm text-success-fg" role="status">Signed out</p>;
  return (
    <form action={action}>
      <input type="hidden" name="sessionId" value={sessionId} />
      <SubmitButton variant="ghost" className="sm:w-auto" pendingLabel="Signing out…">
        Sign out<span className="sr-only"> {device}</span>
      </SubmitButton>
      {state.status === "error" ? <p className="text-sm text-danger-fg" role="alert">{state.message}</p> : null}
    </form>
  );
}

export function SignOutOthersForm() {
  const [state, action] = useActionState(signOutOtherDevicesAction, IDLE);
  const { messageRef } = useFormRefs();
  return (
    <form action={action} className="flex flex-col gap-3">
      <FormMessage state={state} messageRef={messageRef} />
      <SubmitButton variant="outline" pendingLabel="Signing out…">Sign out of all other devices</SubmitButton>
    </form>
  );
}

export function SignOutEverywhereForm() {
  return (
    <form action={signOutEverywhereAction}>
      <SubmitButton variant="ghost" pendingLabel="Signing out…">Sign out everywhere, including here</SubmitButton>
    </form>
  );
}

export function DeleteAccountForm() {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(deleteAccountAction, IDLE);
  const { formRef, messageRef } = useFormRefs();
  useFocusOnResult(state, formRef, messageRef);
  if (!open) {
    return (
      <Button variant="danger" onClick={() => setOpen(true)} aria-expanded={false}>
        Delete my account…
      </Button>
    );
  }
  return (
    <form ref={formRef} action={action} noValidate className="flex flex-col gap-4">
      <FormMessage state={state} messageRef={messageRef} />
      <PasswordField name="password" label="Your password" autoComplete="current-password" state={state} />
      <TextField name="confirm" label="Type DELETE to confirm" required state={state} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
      <div className="flex flex-wrap gap-3">
        <SubmitButton variant="danger" pendingLabel="Deleting…">Permanently delete my account</SubmitButton>
        <Button variant="ghost" size="lg" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Remove button on the Saved page. */
export function UnsaveButton({ kind, id, label }: { kind: "coupon" | "deal" | "store"; id: string; label: string }) {
  const [removed, setRemoved] = useState(false);
  const [busy, setBusy] = useState(false);
  if (removed) return <span className="text-sm text-muted-strong" role="status">Removed</span>;
  return (
    <Button
      variant="ghost"
      size="md"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        const r = await toggleSavedAction(kind, id, false);
        setBusy(false);
        if (!r.saved && !r.error) setRemoved(true);
      }}
    >
      Remove<span className="sr-only"> {label}</span>
    </Button>
  );
}
