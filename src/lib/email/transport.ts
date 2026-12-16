import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { getEmailEnv, type EmailEnv } from "@/lib/env";
import { pushOutbox } from "./outbox";

export type EmailMessage = { to: string; subject: string; text: string; html: string; kind: string; actionUrl?: string };

export class EmailUnavailableError extends Error {
  constructor() {
    super("Email sending is not configured");
    this.name = "EmailUnavailableError";
  }
}

let transporter: { key: string; t: Transporter } | undefined;

function smtpTransport(env: Extract<EmailEnv, { transport: "smtp" }>): Transporter {
  const key = `${env.host}:${env.port}:${env.secure}:${env.user}`;
  if (transporter?.key === key) return transporter.t;
  const t = nodemailer.createTransport({
    host: env.host,
    port: env.port,
    secure: env.secure,
    // Without implicit TLS, STARTTLS is mandatory: the message is never sent in clear text.
    requireTLS: !env.secure,
    auth: { user: env.user, pass: env.password },
    tls: { rejectUnauthorized: true, minVersion: "TLSv1.2" },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
    // Never log message content (it contains one-time links).
    logger: false,
    debug: false,
  });
  transporter = { key, t };
  return t;
}

export function isEmailConfigured(): boolean {
  try {
    return getEmailEnv().transport !== "disabled";
  } catch {
    return false;
  }
}

/**
 * Sends one email. Errors never include the message body or links, so a
 * one-time token cannot reach logs through an error message.
 */
export async function sendEmail(message: EmailMessage): Promise<void> {
  const env = getEmailEnv();
  if (env.transport === "disabled") throw new EmailUnavailableError();
  if (env.transport === "outbox") {
    pushOutbox(message);
    return;
  }
  try {
    await smtpTransport(env).sendMail({ from: env.from, to: message.to, subject: message.subject, text: message.text, html: message.html });
  } catch (err) {
    const code = (err as { code?: unknown }).code;
    throw new Error(`SMTP delivery failed${typeof code === "string" ? ` (${code})` : ""}`);
  }
}
