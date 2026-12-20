"use client";

import { changeUserRoleAction, reinstateUserAction, revokeUserSessionsAction, suspendUserAction } from "@/features/admin/users/actions";
import { FormMessage, PasswordField, SubmitButton } from "@/components/account/form-kit";
import { SelectField, Text, useEditor, type Option } from "./catalog-forms";

/** Account actions on /admin/users/{id}/ (Phase 8C, D-079). The server re-checks every rule. */

export function SuspendForm({ id, name }: { id: string; name: string }) {
  const { state, run, formRef, messageRef } = useEditor(suspendUserAction);
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-4" data-testid="suspend-form">
      <FormMessage state={state} messageRef={messageRef} />
      <input type="hidden" name="id" value={id} />
      <Text name="reason" label="Reason for the record" required multiline rows={2} maxLength={500} hint="Kept in the account history for staff. Not shown to the person." state={state} initial={{}} />
      <div>
        <SubmitButton variant="danger" pendingLabel="Suspending…" className="h-auto min-h-12 py-2 whitespace-normal">
          Suspend {name}
        </SubmitButton>
      </div>
    </form>
  );
}

export function ReinstateForm({ id, name }: { id: string; name: string }) {
  const { state, run, formRef, messageRef } = useEditor(reinstateUserAction);
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-3">
      <FormMessage state={state} messageRef={messageRef} />
      <input type="hidden" name="id" value={id} />
      <div>
        <SubmitButton pendingLabel="Reinstating…" className="h-auto min-h-12 py-2 whitespace-normal">Reinstate {name}</SubmitButton>
      </div>
    </form>
  );
}

export function RevokeSessionsForm({ id, count }: { id: string; count: number }) {
  const { state, run, formRef, messageRef } = useEditor(revokeUserSessionsAction);
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-3">
      <FormMessage state={state} messageRef={messageRef} />
      <input type="hidden" name="id" value={id} />
      <div>
        <SubmitButton variant="outline" pendingLabel="Signing out…" className="h-auto min-h-12 py-2 whitespace-normal">
          Sign out everywhere{count ? ` (${count} ${count === 1 ? "session" : "sessions"})` : ""}
        </SubmitButton>
      </div>
    </form>
  );
}

export function RoleForm({ id, roles }: { id: string; roles: Option[] }) {
  const { state, run, formRef, messageRef } = useEditor(changeUserRoleAction);
  return (
    <form ref={formRef} action={run} noValidate className="flex flex-col gap-4" data-testid="role-form">
      <FormMessage state={state} messageRef={messageRef} />
      <input type="hidden" name="id" value={id} />
      <SelectField name="role" label="New role" required placeholder="Choose a role" options={roles} state={state} initial={{}} hint="The account is signed out everywhere. Administrators must set up two-factor authentication before they can use the admin area." />
      <PasswordField name="password" label="Your password" autoComplete="current-password" state={state} hint="Role changes need your password again." />
      <div>
        <SubmitButton pendingLabel="Changing…">Change role</SubmitButton>
      </div>
    </form>
  );
}
