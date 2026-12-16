import type { Metadata } from "next";
import { Suspense } from "react";
import { pageAvailability, PRIVATE_PAGE_METADATA } from "@/features/accounts/page-helpers";
import { AuthLoading, AuthShell } from "@/components/account/auth-shell";
import { ResetPasswordForm } from "@/components/account/auth-forms";
import { AccountsUnavailable } from "@/components/account/unavailable";

export const metadata: Metadata = { title: "Choose a new password", ...PRIVATE_PAGE_METADATA };

/** The one-time token arrives in the URL fragment (#token=...), which is never sent to the server. */
export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <Reset />
    </Suspense>
  );
}

async function Reset() {
  const availability = await pageAvailability();
  return (
    <AuthShell title="Choose a new password" intro="After the change you are signed out on every device.">
      {availability.ok ? <ResetPasswordForm /> : <AccountsUnavailable availability={availability} />}
    </AuthShell>
  );
}
