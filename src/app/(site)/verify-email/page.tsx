import type { Metadata } from "next";
import { Suspense } from "react";
import { pageAvailability, PRIVATE_PAGE_METADATA } from "@/features/accounts/page-helpers";
import { AuthLoading, AuthShell } from "@/components/account/auth-shell";
import { VerifyEmail } from "@/components/account/auth-forms";
import { AccountsUnavailable } from "@/components/account/unavailable";

export const metadata: Metadata = { title: "Confirm your email", ...PRIVATE_PAGE_METADATA };

/** The one-time token arrives in the URL fragment (#token=...), which is never sent to the server. */
export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <Verify />
    </Suspense>
  );
}

async function Verify() {
  const availability = await pageAvailability();
  return (
    <AuthShell title="Confirm your email">
      {availability.ok ? <VerifyEmail /> : <AccountsUnavailable availability={availability} />}
    </AuthShell>
  );
}
