import "server-only";

/**
 * Development and test outbox (EMAIL_TRANSPORT=outbox, refused in production).
 * Messages live ONLY in this process's memory: they are never written to the
 * database, to disk or to logs, and they disappear when the server stops.
 * At most 50 messages are kept, each for at most one hour.
 */
export type OutboxMessage = {
  id: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  /** The account-flow link in the message, shown as a button on the preview page. */
  actionUrl?: string;
  kind: string;
  sentAt: Date;
};

const MAX_MESSAGES = 50;
const MAX_AGE_MS = 60 * 60 * 1000;

type Store = { messages: OutboxMessage[]; seq: number };
const g = globalThis as typeof globalThis & { __worthacentOutbox?: Store };
const store: Store = (g.__worthacentOutbox ??= { messages: [], seq: 0 });

function prune(now: number): void {
  store.messages = store.messages.filter((m) => now - m.sentAt.getTime() < MAX_AGE_MS).slice(-MAX_MESSAGES);
}

export function pushOutbox(message: Omit<OutboxMessage, "id" | "sentAt">, now = new Date()): OutboxMessage {
  store.seq += 1;
  const entry: OutboxMessage = { ...message, id: `m${store.seq}`, sentAt: now };
  store.messages.push(entry);
  prune(now.getTime());
  return entry;
}

/** Newest first. */
export function listOutbox(now = new Date()): OutboxMessage[] {
  prune(now.getTime());
  return [...store.messages].reverse();
}

export function clearOutbox(): void {
  store.messages = [];
}
