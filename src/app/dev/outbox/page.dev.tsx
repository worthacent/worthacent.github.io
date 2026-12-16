import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { listOutbox } from "@/lib/email/outbox";
import { Alert } from "@/components/ui/alert";
import { Container } from "@/components/ui/container";

export const metadata: Metadata = { title: "Development email outbox", robots: { index: false, follow: false } };

/**
 * DEVELOPMENT ONLY (page.dev.tsx files are not routes in production builds).
 * Also refused unless: NODE_ENV is "development", EMAIL_TRANSPORT is "outbox",
 * and the request's Host is a loopback address. Start the review server with
 * `--hostname 127.0.0.1` so other machines on the network cannot connect at all.
 */
function isLoopbackHost(host: string | null): boolean {
  if (!host) return false;
  const name = host.replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
  return name === "localhost" || name === "127.0.0.1" || name === "::1";
}

export default function OutboxPage() {
  return (
    <Suspense fallback={null}>
      <Outbox />
    </Suspense>
  );
}

async function Outbox() {
  await connection();
  if (process.env.NODE_ENV !== "development" || process.env.EMAIL_TRANSPORT !== "outbox") notFound();
  if (!isLoopbackHost((await headers()).get("host"))) notFound();
  const messages = listOutbox();
  return (
    <Container className="py-8">
      <h1 className="text-h1">Development email outbox</h1>
      <Alert tone="info" className="mt-3">
        Emails are not sent in development. They are kept in this server&apos;s memory for up to one hour (at most 50) and vanish when it stops.
      </Alert>
      {messages.length === 0 ? (
        <p className="mt-6">No emails yet. Register, or request a password reset, to see one here.</p>
      ) : (
        <ol className="mt-6 flex flex-col gap-4" data-testid="outbox">
          {messages.map((m) => (
            <li key={m.id} className="rounded-card border border-border bg-white p-4" data-kind={m.kind} data-to={m.to}>
              <p className="text-sm text-muted-strong">
                To {m.to} · {m.sentAt.toISOString()} · {m.kind}
              </p>
              <h2 className="mt-1 text-h3">{m.subject}</h2>
              <pre className="mt-2 text-sm whitespace-pre-wrap">{m.text}</pre>
              {m.actionUrl ? (
                <p className="mt-2">
                  <a href={m.actionUrl} className="font-medium text-brand-700 underline" data-action-link="">
                    Open the link in this email
                  </a>
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </Container>
  );
}
