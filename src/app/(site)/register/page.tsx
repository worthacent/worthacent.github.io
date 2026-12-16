import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getViewer } from "@/lib/auth/viewer";
import { pageAvailability, PRIVATE_PAGE_METADATA } from "@/features/accounts/page-helpers";
import { AuthLoading, AuthShell } from "@/components/account/auth-shell";
import { RegisterForm } from "@/components/account/auth-forms";
import { AccountsUnavailable } from "@/components/account/unavailable";

export const metadata: Metadata = { title: "Create an account", ...PRIVATE_PAGE_METADATA };

export default function RegisterPage() {
  return (
    <Suspense fallback={<AuthLoading />}>
      <Register />
    </Suspense>
  );
}

async function Register() {
  const availability = await pageAvailability();
  if (availability.ok && (await getViewer())) redirect("/account/");
  return (
    <AuthShell
      title="Create an account"
      intro="Free. You need an account to submit coupons and deals, write reviews and save offers. Browsing and voting on coupons never need one."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login/" className="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-900">
            Sign in
          </Link>
        </>
      }
    >
      {availability.ok ? <RegisterForm /> : <AccountsUnavailable availability={availability} />}
    </AuthShell>
  );
}
