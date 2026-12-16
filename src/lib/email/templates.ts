import { SITE } from "@/config/site";

/**
 * Account emails. Plain, text-first messages with one link each. The link
 * carries its one-time token in the URL FRAGMENT (#token=...), which browsers
 * never send to a server, so tokens cannot appear in server or proxy logs or
 * in Referer headers.
 */
export type RenderedEmail = { subject: string; text: string; html: string; actionUrl?: string; kind: string };

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function layout(heading: string, paragraphs: string[], action?: { label: string; url: string }): string {
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px">${escapeHtml(p)}</p>`).join("");
  const button = action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(action.url)}" style="background:#0b6b4f;color:#fff;padding:12px 20px;border-radius:6px;text-decoration:none;font-weight:600">${escapeHtml(action.label)}</a></p>` +
      `<p style="margin:0 0 16px;font-size:13px;color:#555">If the button does not work, copy this link into your browser:<br>${escapeHtml(action.url)}</p>`
    : "";
  return `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;color:#1f2933;line-height:1.5;max-width:560px;margin:0 auto;padding:24px"><h1 style="font-size:20px;margin:0 0 16px">${escapeHtml(heading)}</h1>${body}${button}<p style="margin:24px 0 0;font-size:13px;color:#555">${escapeHtml(SITE.name)}</p></body></html>`;
}

export function tokenLink(baseURL: string, path: string, token: string): string {
  return `${baseURL}${path}#token=${encodeURIComponent(token)}`;
}

export function verificationEmail(name: string, url: string): RenderedEmail {
  const subject = `Confirm your email for ${SITE.name}`;
  const lines = [`Hi ${name},`, "Please confirm your email address to finish creating your account. The link works for 24 hours.", "If you did not create an account, you can ignore this email."];
  return { kind: "verify-email", subject, actionUrl: url, text: `${lines.join("\n\n")}\n\nConfirm your email: ${url}\n`, html: layout("Confirm your email", lines, { label: "Confirm email", url }) };
}

export function resetPasswordEmail(name: string, url: string): RenderedEmail {
  const subject = `Reset your ${SITE.name} password`;
  const lines = [`Hi ${name},`, "We received a request to reset your password. The link works once, for one hour.", "If you did not ask for this, ignore this email: your password stays the same."];
  return { kind: "reset-password", subject, actionUrl: url, text: `${lines.join("\n\n")}\n\nReset your password: ${url}\n`, html: layout("Reset your password", lines, { label: "Choose a new password", url }) };
}

/** Sent when someone tries to register with an address that already has an account (no enumeration on the form). */
export function existingAccountEmail(name: string, loginUrl: string, resetUrl: string): RenderedEmail {
  const subject = `Someone tried to create a ${SITE.name} account with your email`;
  const lines = [`Hi ${name},`, "Someone tried to create a new account with this email address. You already have an account, so nothing was changed.", `If it was you, sign in at ${loginUrl}. If you forgot your password, reset it at ${resetUrl}.`, "If it was not you, you can ignore this email."];
  return { kind: "existing-account", subject, text: `${lines.join("\n\n")}\n`, html: layout("You already have an account", lines) };
}

export function passwordChangedEmail(name: string): RenderedEmail {
  const subject = `Your ${SITE.name} password was changed`;
  const lines = [`Hi ${name},`, "Your password was just changed, and you were signed out on your other devices.", "If you did not do this, reset your password straight away using “Forgot password” on the sign-in page."];
  return { kind: "password-changed", subject, text: `${lines.join("\n\n")}\n`, html: layout("Password changed", lines) };
}
