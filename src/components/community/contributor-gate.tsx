import type { ReactNode } from "react";
import type { Viewer } from "@/lib/auth/viewer";
import type { AccountsAvailability } from "@/lib/auth/readiness";
import { AccountsUnavailable } from "@/components/account/unavailable";
import { ResendVerificationForm } from "@/components/account/auth-forms";
import { Alert } from "@/components/ui/alert";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";

/**
 * Community pages (D-071): guests see a sign-in prompt and members with an
 * unconfirmed email see a reminder. The Server Actions enforce the same rules.
 */
export function ContributeShell({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <Container className="py-8 sm:py-10">
      <div className="mx-auto w-full max-w-2xl">
        <h1 className="text-h1">{title}</h1>
        <div className="mt-2 text-body">{intro}</div>
        <Card className="mt-6">{children}</Card>
      </div>
    </Container>
  );
}

export function ContributorGate({ availability, viewer, nextPath, children }: { availability: AccountsAvailability; viewer: Viewer | null; nextPath: string; children: ReactNode }) {
  if (!availability.ok) return <AccountsUnavailable availability={availability} />;
  if (!viewer) {
    const next = encodeURIComponent(nextPath);
    return (
      <div className="flex flex-col gap-4">
        <p>You need a free account to contribute. Browsing and voting on coupons never need one.</p>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={`/login/?next=${next}`}>Sign in</ButtonLink>
          <ButtonLink href="/register/" variant="outline">Create an account</ButtonLink>
        </div>
      </div>
    );
  }
  if (!viewer.emailVerified) {
    return (
      <div className="flex flex-col gap-4">
        <Alert tone="warning" title="Confirm your email address first">
          We sent a confirmation link to your email address when you registered.
        </Alert>
        <ResendVerificationForm />
      </div>
    );
  }
  return <>{children}</>;
}
