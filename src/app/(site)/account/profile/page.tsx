import type { Metadata } from "next";
import { ObjectId } from "mongodb";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { hasRole } from "@/lib/auth/roles";
import { requireViewer } from "@/lib/auth/viewer";
import { listDeviceSessions } from "@/features/users/sessions";
import { AccountHeading, AccountLoading, shortDate } from "@/components/account/account-page";
import {
  ChangePasswordForm,
  DeleteAccountForm,
  ProfileForm,
  RevokeSessionButton,
  SignOutEverywhereForm,
  SignOutOthersForm,
} from "@/components/account/account-forms";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "Profile & security", robots: { index: false, follow: false } };

export default function ProfilePage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Profile />
    </Suspense>
  );
}

async function Profile() {
  const viewer = await requireViewer("/account/profile/");
  const sessions = await listDeviceSessions(await getDb(), new ObjectId(viewer.userId), viewer.sessionId);
  return (
    <>
      <AccountHeading title="Profile & security" />
      <div className="flex flex-col gap-6">
        <Card>
          <h2 className="text-h3">Profile</h2>
          <p className="mt-1 mb-4 text-sm text-muted-strong">
            Email: <span className="font-medium text-heading">{viewer.email}</span>{" "}
            {viewer.emailVerified ? <Badge tone="verified">Confirmed</Badge> : <Badge tone="info">Not confirmed</Badge>}
            <span className="block">Your email address is never shown publicly. Changing it is not available yet.</span>
          </p>
          <ProfileForm name={viewer.name} />
        </Card>

        <Card>
          <h2 className="text-h3">Password</h2>
          <p className="mt-1 mb-4 text-sm text-muted-strong">Changing your password signs you out on your other devices.</p>
          <ChangePasswordForm />
        </Card>

        <Card>
          <h2 className="text-h3">Signed-in devices</h2>
          <p className="mt-1 mb-4 text-sm text-muted-strong">
            We keep only a device label such as “Edge on Windows”, never your IP address.
          </p>
          <ul className="divide-y divide-border">
            {sessions.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-medium text-heading">
                    {s.device} {s.current ? <Badge tone="brand">This device</Badge> : null}
                  </p>
                  <p className="text-sm text-muted-strong">
                    Signed in {shortDate(s.createdAt)} · last active {shortDate(s.lastActiveAt)}
                  </p>
                </div>
                {s.current ? null : <RevokeSessionButton sessionId={s.id} device={s.device} />}
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            {sessions.length > 1 ? <SignOutOthersForm /> : null}
            <SignOutEverywhereForm />
          </div>
        </Card>

        <Card>
          <h2 className="text-h3">Delete account</h2>
          {hasRole(viewer.role, "moderator") ? (
            <p className="mt-1 text-sm text-muted-strong">Staff accounts cannot be deleted here. An administrator must remove your staff role first.</p>
          ) : (
            <>
              <p className="mt-1 mb-4 text-sm text-muted-strong">
                This permanently deletes your account, your reviews, saved items and notifications, and your submissions that were not
                published. Coupons and deals already published stay on the site without your name. This cannot be undone.
              </p>
              <DeleteAccountForm />
            </>
          )}
        </Card>
      </div>
    </>
  );
}
