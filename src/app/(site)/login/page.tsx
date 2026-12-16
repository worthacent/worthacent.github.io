import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getViewer } from "@/lib/auth/viewer";
import { safeNextPath } from "@/features/accounts/schemas";
import { pageAvailability, PRIVATE_PAGE_METADATA } from "@/features/accounts/page-helpers";
import { AuthLoading, AuthShell } from "@/components/account/auth-shell";
import { LoginForm } from "@/components/account/auth-forms";
import { AccountsUnavailable } from "@/components/account/unavailable";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Sign in", ...PRIVATE_PAGE_METADATA };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AuthLoading />}>
      <Login searchParams={searchParams} />
    </Suspense>
  );
}

async function Login({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const next = safeNextPath(first(sp.next));
  const availability = await pageAvailability();
  if (availability.ok && (await getViewer())) redirect(next);
  const notice =
    first(sp.deleted) === "1"
      ? "Your account and its personal data were deleted."
      : first(sp.signedOut) === "everywhere"
        ? "You were signed out on every device."
        : undefined;
  return (
    <AuthShell
      title="Sign in"
      intro="Sign in to submit coupons and deals, write reviews and save offers."
      footer={
        <>
          New to WorthACent?{" "}
          <Link href="/register/" className="font-medium text-brand-700 underline underline-offset-2 hover:text-brand-900">
            Create an account
          </Link>
        </>
      }
    >
      {notice ? (
        <Alert tone="success" className="mb-4" live>
          {notice}
        </Alert>
      ) : null}
      {availability.ok ? <LoginForm next={next} /> : <AccountsUnavailable availability={availability} />}
    </AuthShell>
  );
}
