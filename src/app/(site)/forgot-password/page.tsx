import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { pageAvailability, PRIVATE_PAGE_METADATA } from "@/features/accounts/page-helpers";
import { AuthLoading, AuthShell } from "@/components/account/auth-shell";
import { ForgotPasswordForm } from "@/components/account/auth-forms";
import { AccountsUnavailable } from "@/components/account/unavailable";

export const metadata: Metadata = { title: "Forgot your password?", ...PRIVATE_PAGE_METADATA };

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <Forgot />
    </Suspense>
  );
}

async function Forgot() {
  const availability = await pageAvailability();
  return (
    <AuthShell
      title="Forgot your password?"
      intro="Enter the email address of your account. We will send you a link to choose a new password."
      footer={
        <Link href="/login/" className="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-900">
          Back to sign in
        </Link>
      }
    >
      {availability.ok ? <ForgotPasswordForm /> : <AccountsUnavailable availability={availability} />}
    </AuthShell>
  );
}
