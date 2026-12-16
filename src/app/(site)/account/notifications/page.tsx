import type { Metadata } from "next";
import Link from "next/link";
import { ObjectId } from "mongodb";
import { Suspense } from "react";
import { getDb } from "@/lib/db/client";
import { requireViewer } from "@/lib/auth/viewer";
import { markNotificationsReadAction } from "@/features/accounts/actions";
import { listNotifications } from "@/features/notifications/repository";
import { NOTIFICATION_RETENTION_DAYS } from "@/features/notifications/model";
import { AccountHeading, AccountLoading, shortDate } from "@/components/account/account-page";
import { SubmitButton } from "@/components/account/form-kit";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Notifications", robots: { index: false, follow: false } };

export default function NotificationsPage() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <Notifications />
    </Suspense>
  );
}

async function Notifications() {
  const viewer = await requireViewer("/account/notifications/");
  const list = await listNotifications(await getDb(), new ObjectId(viewer.userId));
  const unread = list.filter((n) => !n.readAt).length;
  return (
    <>
      <AccountHeading
        title="Notifications"
        description={`Moderation decisions about your contributions. Kept for ${NOTIFICATION_RETENTION_DAYS} days.`}
        action={
          unread > 0 ? (
            <form action={markNotificationsReadAction}>
              <SubmitButton variant="outline" pendingLabel="Marking…">Mark all as read</SubmitButton>
            </form>
          ) : undefined
        }
      />
      {list.length === 0 ? (
        <EmptyState title="No notifications" description="You will see a notice here when a moderator decides one of your contributions." />
      ) : (
        <ul className="divide-y divide-border rounded-card border border-border bg-white">
          {list.map((n) => (
            <li key={n._id.toHexString()} className="px-4 py-3">
              <p className="font-medium break-words text-heading">
                {n.readAt ? null : <Badge tone="brand">New</Badge>} {n.title}
              </p>
              {n.body ? <p className="mt-1 text-sm break-words">Reason: {n.body}</p> : null}
              <p className="mt-1 text-sm text-muted-strong">
                {shortDate(n.createdAt)}
                {n.href ? (
                  <>
                    {" · "}
                    <Link href={n.href} className="inline-flex min-h-11 items-center font-medium text-brand-700 underline underline-offset-2">
                      View
                    </Link>
                  </>
                ) : null}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
