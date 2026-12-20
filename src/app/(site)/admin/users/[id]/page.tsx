import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { can } from "@/lib/auth/permissions";
import { userStatusSchemaReady } from "@/lib/auth/readiness";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { requireAdmin } from "@/lib/auth/viewer";
import { oneParam } from "@/features/admin/catalog/shared";
import { entityHistory } from "@/features/admin/moderation/repository";
import { assignableRoles, canManageAccount, loadUserProfile } from "@/features/admin/users/repository";
import { AccountLoading } from "@/components/account/account-page";
import { adminDate, AdminHeading, cell, DataTable, SavedNotice, tableLink } from "@/components/admin/catalog-ui";
import { DecisionBadge, Panel } from "@/components/admin/moderation-ui";
import { ReinstateForm, RevokeSessionsForm, RoleForm, SuspendForm } from "@/components/admin/user-forms";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = { title: "User", robots: { index: false, follow: false } };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function UserPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AccountLoading />}>
      <User params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const ACTION_TEXT: Record<string, string> = {
  "user.suspend": "Suspended",
  "user.reinstate": "Reinstated",
  "user.sessions_revoke": "Signed out everywhere",
  "user.role_change": "Role changed",
  "twofactor.reset": "Two-factor reset from the command line",
};

async function User({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const viewer = await requireAdmin("users.view");
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const db = await getDb();
  const profile = await loadUserProfile(db, id);
  if (!profile) notFound();
  const self = profile.id === viewer.userId;
  const manage = !self && canManageAccount(viewer.role, profile.role);
  const roles = self ? [] : assignableRoles({ userId: viewer.userId, role: viewer.role }, profile.id, profile.role);
  const [history, statusReady] = await Promise.all([
    can(viewer.role, "audit.view_all") ? entityHistory(db, "users", profile.id) : Promise.resolve(null),
    userStatusSchemaReady(db),
  ]);
  return (
    <>
      <AdminHeading
        title={profile.name}
        back={{ href: "/admin/users/", label: "Users" }}
        description={
          <span className="flex flex-wrap items-center gap-2 text-sm">
            {profile.role === "user" ? <Badge>Member</Badge> : <Badge tone="brand">{ROLE_LABELS[profile.role]}</Badge>}
            {profile.status === "suspended" ? <Badge tone="danger">Suspended</Badge> : <Badge tone="verified">Active</Badge>}
            <span className="break-all text-muted-strong">{profile.email}</span>
          </span>
        }
      />
      <SavedNotice saved={oneParam(sp.saved, 20)} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Account" testId="account-summary">
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt className="text-muted-strong">Joined</dt>
              <dd>{adminDate(profile.createdAt)}</dd>
              <dt className="text-muted-strong">Email</dt>
              <dd>{profile.emailVerified ? "Confirmed" : "Not confirmed"}</dd>
              <dt className="text-muted-strong">Two-factor</dt>
              <dd>{profile.twoFactorEnabled ? "On" : "Off"}</dd>
              <dt className="text-muted-strong">Contributions</dt>
              <dd>
                {plural(profile.contributions.counts.submissions, "submission")}, {plural(profile.contributions.counts.reviews, "review")},{" "}
                {plural(profile.contributions.counts.saved, "saved item")}, {plural(profile.contributions.counts.reports, "review report")}
              </dd>
            </dl>
            {profile.status === "suspended" ? (
              <Alert tone="warning" className="mt-3">
                Suspended {profile.suspendedAt ? adminDate(profile.suspendedAt) : ""}
                {profile.suspendedByName ? ` by ${profile.suspendedByName}` : ""}. Reason: {profile.suspensionReason ?? "not recorded"}
              </Alert>
            ) : null}
          </Panel>

          <Panel title="Recent submissions" testId="user-submissions">
            {profile.contributions.submissions.length ? (
              <DataTable caption="Recent submissions" head={["Submission", "Status", "Submitted"]} minWidth="28rem">
                {profile.contributions.submissions.map((s) => (
                  <tr key={s.id}>
                    <td className={cell}>
                      <Link href={`/admin/submissions/${s.id}/`} className={tableLink}>
                        {s.title}
                      </Link>
                    </td>
                    <td className={cell}>
                      <DecisionBadge status={s.status} />
                    </td>
                    <td className={`${cell} text-muted-strong`}>{adminDate(s.createdAt)}</td>
                  </tr>
                ))}
              </DataTable>
            ) : (
              <p className="text-muted-strong">No submissions.</p>
            )}
          </Panel>

          <Panel title="Recent reviews" testId="user-reviews">
            {profile.contributions.reviews.length ? (
              <DataTable caption="Recent reviews" head={["Review", "Status", "Updated"]} minWidth="28rem">
                {profile.contributions.reviews.map((r) => (
                  <tr key={r.id}>
                    <td className={cell}>
                      <Link href={`/admin/reviews/${r.id}/`} className={tableLink}>
                        {r.title}
                      </Link>
                      <span className="block text-muted-strong">{r.rating} of 5</span>
                    </td>
                    <td className={cell}>
                      <DecisionBadge status={r.status} />
                    </td>
                    <td className={`${cell} text-muted-strong`}>{adminDate(r.updatedAt)}</td>
                  </tr>
                ))}
              </DataTable>
            ) : (
              <p className="text-muted-strong">No reviews.</p>
            )}
          </Panel>

          {history ? (
            <Panel title="Account history" testId="user-history">
              {history.length ? (
                <ol className="flex flex-col gap-3">
                  {history.map((h) => (
                    <li key={h.id} className="border-l-2 border-border pl-3">
                      <p className="font-medium text-heading">
                        {ACTION_TEXT[h.action] ?? h.action} by {h.actorName}
                      </p>
                      <p className="text-muted-strong">{adminDate(h.at)}</p>
                      {h.reason ? <p>Reason: {h.reason}</p> : null}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-muted-strong">No staff changes to this account.</p>
              )}
            </Panel>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col gap-5">
          <Panel title="Sessions" testId="user-sessions">
            {profile.sessions.length ? (
              <ul className="flex flex-col gap-2">
                {profile.sessions.map((s) => (
                  <li key={s.id}>
                    <span className="font-medium text-heading">{s.device}</span>
                    <span className="block text-muted-strong">
                      Signed in {adminDate(s.createdAt)} · last active {adminDate(s.lastActiveAt)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-strong">Not signed in anywhere.</p>
            )}
            {manage && profile.sessions.length ? (
              <div className="mt-3">
                <RevokeSessionsForm id={profile.id} count={profile.sessions.length} />
              </div>
            ) : null}
          </Panel>

          {self ? (
            <Alert tone="info">This is your account. Manage your own sessions and two-factor authentication on the Security page.</Alert>
          ) : null}

          {manage ? (
            <Panel title={profile.status === "suspended" ? "Reinstate" : "Suspend"} testId="suspension">
              {!statusReady ? (
                <p className="text-muted-strong">Suspension becomes available after the Phase 8C database update is approved and applied.</p>
              ) : profile.status === "suspended" ? (
                <ReinstateForm id={profile.id} name={profile.name} />
              ) : (
                <>
                  <p className="mb-3 text-muted-strong">A suspended account is signed out everywhere and cannot sign in until it is reinstated. Its published contributions stay.</p>
                  <SuspendForm id={profile.id} name={profile.name} />
                </>
              )}
            </Panel>
          ) : null}

          {roles.length ? (
            <Panel title="Role" testId="role">
              <RoleForm id={profile.id} roles={roles.map((r) => ({ value: r, label: r === "user" ? "Member (no staff role)" : ROLE_LABELS[r] }))} />
            </Panel>
          ) : null}
        </div>
      </div>
    </>
  );
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}
