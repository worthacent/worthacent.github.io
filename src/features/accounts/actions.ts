"use server";

import { ObjectId } from "mongodb";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { col } from "@/lib/db/collections";
import { getAuth } from "@/lib/auth/auth";
import { checkLimits, isAllowedOrigin, retryMessage, type LimitScope } from "@/lib/auth/guards";
import { accountsAvailability } from "@/lib/auth/readiness";
import { getViewer } from "@/lib/auth/viewer";
import { sendEmail } from "@/lib/email/transport";
import { passwordChangedEmail } from "@/lib/email/templates";
import { redactForLog } from "@/lib/auth/log";
import { revokeAllSessions, revokeDeviceSession } from "@/features/users/sessions";
import { markNotificationsRead } from "@/features/notifications/repository";
import { authErrorCode } from "./errors";
import type { FormState } from "./form-state";
import { SIGNED_IN_HINT_COOKIE, signedInHintOptions } from "./hint-cookie";
import {
  changePasswordSchema,
  deleteAccountSchema,
  fieldErrors,
  forgotSchema,
  loginSchema,
  profileSchema,
  registerSchema,
  resetSchema,
  safeNextPath,
  tokenSchema,
} from "./schemas";

/**
 * Account Server Actions (D-071). Every action:
 * 1. checks the Origin header (in addition to Next.js's own Server Action check)
 * 2. refuses to run until the account collections exist and email works
 * 3. validates input with the shared schemas
 * 4. applies HMAC-keyed rate limits (email, account and, behind a verified proxy, IP)
 * Responses never reveal whether an email address has an account.
 */

const UNAVAILABLE: FormState = { status: "error", message: "Accounts are not available yet. Please try again later." };
const BLOCKED: FormState = { status: "error", message: "This request was blocked. Reload the page and try again." };
const FAILED: FormState = { status: "error", message: "Something went wrong. Please try again." };

function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

async function guard(scope: LimitScope, subject: { email?: string; userId?: string }): Promise<{ h: Headers; error?: FormState }> {
  const h = await headers();
  if (!isAllowedOrigin(h)) return { h, error: BLOCKED };
  const db = await getDb();
  const availability = await accountsAvailability(db);
  if (!availability.ok) return { h, error: UNAVAILABLE };
  const limit = await checkLimits(db, h, scope, subject);
  if (!limit.allowed) return { h, error: { status: "error", message: retryMessage(limit.retryAt) } };
  return { h };
}

function logFailure(where: string, err: unknown): void {
  console.error(`[accounts] ${where}: ${redactForLog(err instanceof Error ? `${err.name}: ${err.message}` : "error")}`);
}

async function setSignedInHint(): Promise<void> {
  (await cookies()).set(SIGNED_IN_HINT_COOKIE, "1", signedInHintOptions());
}

async function clearSignedInHint(): Promise<void> {
  (await cookies()).delete(SIGNED_IN_HINT_COOKIE);
}

// ── Registration, sign-in, sign-out ───────────────────────────────────

export async function registerAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const raw = { name: str(fd, "name"), email: str(fd, "email"), password: str(fd, "password") };
  const parsed = registerSchema.safeParse(raw);
  const values = { name: raw.name, email: raw.email };
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error), values };
  const { h, error } = await guard("sign-up", { email: parsed.data.email });
  if (error) return { ...error, values };
  try {
    const auth = await getAuth();
    await auth.api.signUpEmail({ body: { name: parsed.data.name, email: parsed.data.email, password: parsed.data.password }, headers: h });
  } catch (err) {
    const code = authErrorCode(err);
    if (code === "PASSWORD_TOO_SHORT" || code === "PASSWORD_TOO_LONG") {
      return { status: "error", fieldErrors: { password: "Choose a password of 10 to 128 characters." }, values };
    }
    // An existing address gets the same answer as a new one (no account enumeration).
    if (code !== "USER_ALREADY_EXISTS" && code !== "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL") {
      logFailure("sign-up", err);
      return { ...FAILED, values };
    }
  }
  return {
    status: "success",
    message: `Check your inbox. If ${parsed.data.email} can be used for a new account, we sent a link to confirm it. The link works for 24 hours.`,
  };
}

export async function loginAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const raw = { email: str(fd, "email"), password: str(fd, "password"), remember: fd.get("remember") === "on" };
  const next = safeNextPath(str(fd, "next"));
  const values = { email: raw.email };
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error), values };
  const { h, error } = await guard("sign-in", { email: parsed.data.email });
  if (error) return { ...error, values };
  let needsSecondFactor = false;
  try {
    const auth = await getAuth();
    const result: unknown = await auth.api.signInEmail({
      body: { email: parsed.data.email, password: parsed.data.password, rememberMe: parsed.data.remember },
      headers: h,
    });
    // Accounts with two-factor authentication (D-074): the password was right,
    // but no session exists yet; Better Auth set a short-lived challenge cookie.
    needsSecondFactor = typeof result === "object" && result !== null && (result as { twoFactorRedirect?: unknown }).twoFactorRedirect === true;
  } catch (err) {
    const code = authErrorCode(err);
    if (code === "ACCOUNT_SUSPENDED") {
      // Only reachable with the correct password (the session hook runs after it is checked).
      return { status: "error", message: "This account is suspended, so it cannot sign in.", values };
    }
    if (code === "EMAIL_NOT_VERIFIED") {
      // Only reachable with the correct password. A fresh link was sent (sendOnSignIn).
      return { status: "error", message: "Please confirm your email address first. We sent you a new confirmation link.", values };
    }
    if (code === "INVALID_EMAIL_OR_PASSWORD" || code === "INVALID_PASSWORD" || code === "USER_NOT_FOUND" || code === "CREDENTIAL_ACCOUNT_NOT_FOUND") {
      return { status: "error", message: "The email or password is incorrect.", values };
    }
    logFailure("sign-in", err);
    return { ...FAILED, values };
  }
  if (needsSecondFactor) redirect(`/login/two-factor/?next=${encodeURIComponent(next)}`);
  await setSignedInHint();
  redirect(next);
}

export async function logoutAction(): Promise<void> {
  const h = await headers();
  if (isAllowedOrigin(h)) {
    try {
      const auth = await getAuth();
      await auth.api.signOut({ headers: h });
    } catch (err) {
      logFailure("sign-out", err);
    }
  }
  await clearSignedInHint();
  redirect("/");
}

// ── Email verification and password recovery ─────────────────────────

export async function verifyEmailAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const token = tokenSchema.safeParse(str(fd, "token"));
  if (!token.success) return { status: "error", message: "This confirmation link is not valid. Request a new one below." };
  const { h, error } = await guard("verify-email", {});
  if (error) return error;
  try {
    const auth = await getAuth();
    await auth.api.verifyEmail({ query: { token: token.data }, headers: h });
  } catch (err) {
    const code = authErrorCode(err);
    if (code === "TOKEN_EXPIRED") return { status: "error", message: "This confirmation link has expired. Request a new one below." };
    if (code === "INVALID_TOKEN" || code === "USER_NOT_FOUND") return { status: "error", message: "This confirmation link is not valid. Request a new one below." };
    logFailure("verify-email", err);
    return FAILED;
  }
  return { status: "success", message: "Your email address is confirmed. You can sign in now." };
}

export async function resendVerificationAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = forgotSchema.safeParse({ email: str(fd, "email") });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error), values: { email: str(fd, "email") } };
  const { h, error } = await guard("resend-verification", { email: parsed.data.email });
  if (error) return error;
  try {
    const auth = await getAuth();
    await auth.api.sendVerificationEmail({ body: { email: parsed.data.email }, headers: h });
  } catch (err) {
    if (!authErrorCode(err)) logFailure("resend-verification", err);
  }
  return { status: "success", message: `If ${parsed.data.email} has an account that still needs confirming, we sent a new link.` };
}

export async function forgotPasswordAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = forgotSchema.safeParse({ email: str(fd, "email") });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error), values: { email: str(fd, "email") } };
  const { h, error } = await guard("forgot-password", { email: parsed.data.email });
  if (error) return { ...error, values: { email: parsed.data.email } };
  try {
    const auth = await getAuth();
    await auth.api.requestPasswordReset({ body: { email: parsed.data.email }, headers: h });
  } catch (err) {
    // Same answer either way (no account enumeration); delivery problems are logged without the address.
    logFailure("forgot-password", err);
  }
  return { status: "success", message: `If ${parsed.data.email} has an account, we sent a link to reset the password. It works once, for one hour.` };
}

export async function resetPasswordAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = resetSchema.safeParse({ token: str(fd, "token"), password: str(fd, "password"), confirm: str(fd, "confirm") });
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error);
    if (errors.token) return { status: "error", message: "This reset link is not valid. Request a new one." };
    return { status: "error", fieldErrors: errors };
  }
  const { h, error } = await guard("reset-password", {});
  if (error) return error;
  try {
    const auth = await getAuth();
    await auth.api.resetPassword({ body: { newPassword: parsed.data.password, token: parsed.data.token }, headers: h });
  } catch (err) {
    const code = authErrorCode(err);
    if (code === "INVALID_TOKEN" || code === "USER_NOT_FOUND") {
      return { status: "error", message: "This reset link has expired or was already used. Request a new one." };
    }
    if (code === "PASSWORD_TOO_SHORT" || code === "PASSWORD_TOO_LONG") return { status: "error", fieldErrors: { password: "Choose a password of 10 to 128 characters." } };
    logFailure("reset-password", err);
    return FAILED;
  }
  // Every session was revoked by the reset (revokeSessionsOnPasswordReset).
  await clearSignedInHint();
  return { status: "success", message: "Your password was changed and you were signed out everywhere. Sign in with your new password." };
}

// ── Signed-in account management ─────────────────────────────────────

async function signedIn(scope: LimitScope) {
  const viewer = await getViewer();
  if (!viewer) return { error: { status: "error", message: "Your session has ended. Please sign in again." } as FormState };
  const { h, error } = await guard(scope, { userId: viewer.userId });
  if (error) return { error };
  return { viewer, h };
}

export async function updateProfileAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = profileSchema.safeParse({ name: str(fd, "name") });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error), values: { name: str(fd, "name") } };
  const ctx = await signedIn("profile");
  if (ctx.error) return ctx.error;
  try {
    const auth = await getAuth();
    await auth.api.updateUser({ body: { name: parsed.data.name }, headers: ctx.h });
    // Keep the name on the member's reviews in step.
    await col(await getDb(), "reviews").updateMany({ userId: new ObjectId(ctx.viewer.userId) }, { $set: { authorName: parsed.data.name } });
  } catch (err) {
    logFailure("profile", err);
    return FAILED;
  }
  return { status: "success", message: "Your display name was updated." };
}

export async function changePasswordAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = changePasswordSchema.safeParse({ current: str(fd, "current"), password: str(fd, "password"), confirm: str(fd, "confirm") });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error) };
  const ctx = await signedIn("change-password");
  if (ctx.error) return ctx.error;
  try {
    const auth = await getAuth();
    await auth.api.changePassword({
      body: { currentPassword: parsed.data.current, newPassword: parsed.data.password, revokeOtherSessions: true },
      headers: ctx.h,
    });
  } catch (err) {
    const code = authErrorCode(err);
    if (code === "INVALID_PASSWORD") return { status: "error", fieldErrors: { current: "Your current password is incorrect." } };
    if (code === "PASSWORD_TOO_SHORT" || code === "PASSWORD_TOO_LONG") return { status: "error", fieldErrors: { password: "Choose a password of 10 to 128 characters." } };
    logFailure("change-password", err);
    return FAILED;
  }
  await sendEmail({ to: ctx.viewer.email, ...passwordChangedEmail(ctx.viewer.name) }).catch((err: unknown) => logFailure("password-changed notice", err));
  return { status: "success", message: "Your password was changed. Your other devices were signed out." };
}

export async function revokeSessionAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const ctx = await signedIn("sessions");
  if (ctx.error) return ctx.error;
  const sessionId = str(fd, "sessionId");
  if (sessionId === ctx.viewer.sessionId) return { status: "error", message: "To sign out of this device, use Sign out." };
  const ok = await revokeDeviceSession(await getDb(), new ObjectId(ctx.viewer.userId), sessionId);
  return ok ? { status: "success", message: "That device was signed out." } : { status: "error", message: "That session was not found. It may have ended already." };
}

export async function signOutOtherDevicesAction(): Promise<FormState> {
  const ctx = await signedIn("sessions");
  if (ctx.error) return ctx.error;
  const n = await revokeAllSessions(await getDb(), new ObjectId(ctx.viewer.userId), ctx.viewer.sessionId);
  return { status: "success", message: n === 0 ? "You are not signed in on any other device." : `Signed out of ${n} other ${n === 1 ? "device" : "devices"}.` };
}

export async function signOutEverywhereAction(): Promise<void> {
  const viewer = await getViewer();
  const h = await headers();
  if (viewer && isAllowedOrigin(h)) await revokeAllSessions(await getDb(), new ObjectId(viewer.userId));
  const jar = await cookies();
  for (const c of jar.getAll()) if (/^(?:__Secure-)?wac\./.test(c.name)) jar.delete(c.name);
  await clearSignedInHint();
  redirect("/login/?signedOut=everywhere");
}

export async function deleteAccountAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const parsed = deleteAccountSchema.safeParse({ password: str(fd, "password"), confirm: str(fd, "confirm").trim() });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error) };
  const ctx = await signedIn("delete-account");
  if (ctx.error) return ctx.error;
  try {
    const auth = await getAuth();
    await auth.api.deleteUser({ body: { password: parsed.data.password }, headers: ctx.h });
  } catch (err) {
    const code = authErrorCode(err);
    if (code === "INVALID_PASSWORD") return { status: "error", fieldErrors: { password: "That password is incorrect." } };
    if (code === "STAFF_ACCOUNT" || (err as { body?: { message?: string } })?.body?.message === "STAFF_ACCOUNT") {
      return { status: "error", message: "Staff accounts cannot be deleted here. Ask an administrator to remove your staff role first." };
    }
    logFailure("delete-account", err);
    return FAILED;
  }
  await clearSignedInHint();
  redirect("/login/?deleted=1");
}

export async function markNotificationsReadAction(): Promise<void> {
  const viewer = await getViewer();
  const h = await headers();
  if (!viewer || !isAllowedOrigin(h)) return;
  await markNotificationsRead(await getDb(), new ObjectId(viewer.userId));
}
