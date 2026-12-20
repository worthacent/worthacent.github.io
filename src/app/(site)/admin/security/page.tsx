import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requiresTwoFactor } from "@/lib/auth/permissions";
import { twoFactorSchemaReady } from "@/lib/auth/readiness";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { mustSetUpTwoFactor, requireAdmin } from "@/lib/auth/viewer";
import { AccountLoading } from "@/components/account/account-page";
import { DisableTwoFactor, RegenerateRecoveryCodes, TwoFactorSetup } from "@/components/security/security-forms";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = { title: "Admin security", robots: { index: false, follow: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function AdminSecurityPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Security searchParams={searchParams} />
    </Suspense>
  );
}

const link = "font-medium text-brand-700 underline underline-offset-2 hover:text-brand-900";
const card = "mt-6 rounded-card border border-border bg-white p-4 sm:p-6";

async function Security({ searchParams }: { searchParams: SearchParams }) {
  const viewer = await requireAdmin("security.self");
  const sp = await searchParams;
  // Notices after a redirect from the setup and turn-off forms. They only
  // describe the account's current state, so a hand-typed URL proves nothing.
  const notice =
    sp.enabled === "1" && viewer.twoFactorEnabled
      ? "Two-factor authentication is on. Your other devices were signed out."
      : sp.disabled === "1" && !viewer.twoFactorEnabled
        ? "Two-factor authentication is off. Your other devices were signed out."
        : null;
  const ready = await twoFactorSchemaReady(await getDb());
  const required = requiresTwoFactor(viewer.role);
  return (
    <>
      <h1 className="text-h1">Security</h1>
      <p className="mt-1 text-body">
        Two-factor authentication for your staff account ({ROLE_LABELS[viewer.role]}).{" "}
        {required ? "It is required for your role." : "It is optional for your role, and recommended."}
      </p>

      {notice ? (
        <Alert tone="success" className="mt-6" live>
          {notice}
        </Alert>
      ) : null}

      {mustSetUpTwoFactor(viewer) ? (
        <Alert tone="warning" title="Set up two-factor authentication to continue" className="mt-6">
          Administrators must use an authenticator app. The rest of the admin area opens once it is on.
        </Alert>
      ) : null}

      <section aria-labelledby="tfa" className={card}>
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="tfa" className="text-h3">
            Authenticator app
          </h2>
          <span data-testid="tfa-status">
            <Badge tone={viewer.twoFactorEnabled ? "verified" : "neutral"}>{viewer.twoFactorEnabled ? "On" : "Off"}</Badge>
          </span>
        </div>
        <div className="mt-4">
          {!ready ? (
            <Alert tone="info" title="Not available yet">
              Two-factor setup needs a database update that has not been applied to this environment.
            </Alert>
          ) : viewer.twoFactorEnabled ? (
            <p className="text-body">Each sign-in asks for a code from your authenticator app, or a recovery code.</p>
          ) : (
            <TwoFactorSetup />
          )}
        </div>
      </section>

      {ready && viewer.twoFactorEnabled ? (
        <section aria-labelledby="codes" className={card}>
          <h2 id="codes" className="text-h3">
            Recovery codes
          </h2>
          <div className="mt-4">
            <RegenerateRecoveryCodes />
          </div>
        </section>
      ) : null}

      {ready && viewer.twoFactorEnabled && !required ? (
        <section aria-labelledby="off" className={card}>
          <h2 id="off" className="text-h3">
            Turn off
          </h2>
          <div className="mt-4">
            <DisableTwoFactor />
          </div>
        </section>
      ) : null}

      <section aria-labelledby="devices" className={card}>
        <h2 id="devices" className="text-h3">
          Signed-in devices and password
        </h2>
        <p className="mt-2 text-body">
          See and sign out your devices, or change your password, on{" "}
          <Link href="/account/profile/" className={link}>
            Profile &amp; security
          </Link>
          . Turning two-factor authentication on or off signs out your other devices.
        </p>
      </section>
    </>
  );
}
