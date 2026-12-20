import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getViewer } from "@/lib/auth/viewer";
import { safeNextPath } from "@/features/accounts/schemas";
import { pageAvailability, PRIVATE_PAGE_METADATA } from "@/features/accounts/page-helpers";
import { twoFactorChallengeCookie } from "@/features/security/challenge";
import { AuthLoading, AuthShell } from "@/components/account/auth-shell";
import { AccountsUnavailable } from "@/components/account/unavailable";
import { SignInCodeForm } from "@/components/security/sign-in-code-form";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Two-factor sign-in", ...PRIVATE_PAGE_METADATA };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default function TwoFactorSignInPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AuthLoading />}>
      <TwoFactorSignIn searchParams={searchParams} />
    </Suspense>
  );
}

const link = "font-medium text-brand-700 underline underline-offset-2 hover:text-brand-900";

async function TwoFactorSignIn({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const next = safeNextPath(first(sp.next));
  const availability = await pageAvailability();
  if (availability.ok && (await getViewer())) redirect(next);
  const challenge = availability.ok ? await twoFactorChallengeCookie() : undefined;
  return (
    <AuthShell
      title="Two-factor sign-in"
      intro="Your password was correct. Confirm it’s you with your authenticator app."
      footer={
        <Link href={`/login/?next=${encodeURIComponent(next)}`} className={link}>
          Back to sign in
        </Link>
      }
    >
      {!availability.ok ? (
        <AccountsUnavailable availability={availability} />
      ) : challenge ? (
        <SignInCodeForm next={next} />
      ) : (
        <Alert tone="warning" title="Sign in again">
          This step expires after 10 minutes, or after too many incorrect codes. Enter your email and password again to get a new one.
        </Alert>
      )}
    </AuthShell>
  );
}
