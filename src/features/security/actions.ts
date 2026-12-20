"use server";

import { ObjectId } from "mongodb";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/db/client";
import { col } from "@/lib/db/collections";
import { getAuth } from "@/lib/auth/auth";
import { CODE_ALREADY_USED } from "@/lib/auth/totp-replay";
import { checkLimits, isAllowedOrigin, retryMessage } from "@/lib/auth/guards";
import { requiresTwoFactor } from "@/lib/auth/permissions";
import { accountsAvailability, twoFactorSchemaReady } from "@/lib/auth/readiness";
import { authErrorCode } from "@/features/accounts/errors";
import type { FormState } from "@/features/accounts/form-state";
import { SIGNED_IN_HINT_COOKIE, signedInHintOptions } from "@/features/accounts/hint-cookie";
import { safeNextPath } from "@/features/accounts/schemas";
import { ADMIN_FAILED, adminGuard, auditStaffAction, logAdminFailure, type AdminContext } from "@/features/admin/guard";
import { twoFactorChallengeCookie } from "./challenge";
import type { RecoveryCodesState, SetupStartState } from "./state";
import { normalizeRecoveryCode, normalizeTotpCode, setupKeyFromUri } from "./totp";

/**
 * Two-factor Server Actions (D-074). Better Auth's two-factor plugin does the
 * cryptography (encrypted secret and recovery codes, TOTP checks, per-challenge
 * attempt limit, account lockout); these actions add the Origin check, our
 * rate limits, readiness checks, role rules, session revocation and audit
 * entries. Codes, secrets and passwords are never logged or audited.
 */

function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

const BLOCKED: FormState = { status: "error", message: "This request was blocked. Reload the page and try again." };
const EXPIRED: FormState = {
  status: "error",
  message: "This sign-in step has expired or was used too many times. Please sign in again.",
};

// ── Sign-in: second step ──────────────────────────────────────────────

export async function verifySignInCodeAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const method = str(fd, "method") === "recovery" ? "recovery" : "totp";
  const next = safeNextPath(str(fd, "next"));
  const code = method === "totp" ? normalizeTotpCode(str(fd, "code")) : normalizeRecoveryCode(str(fd, "code"));
  if (!code) {
    return {
      status: "error",
      fieldErrors: {
        code: method === "totp" ? "Enter the 6-digit code from your authenticator app." : "Enter a recovery code, for example abcde-12345.",
      },
    };
  }
  const h = await headers();
  if (!isAllowedOrigin(h)) return BLOCKED;
  const db = await getDb();
  if (!(await accountsAvailability(db)).ok) return { status: "error", message: "Accounts are not available yet. Please try again later." };
  const challenge = await twoFactorChallengeCookie();
  if (!challenge) return EXPIRED;
  const limit = await checkLimits(db, h, "two-factor", { userId: `challenge:${challenge}` });
  if (!limit.allowed) return { status: "error", message: retryMessage(limit.retryAt) };
  try {
    const auth = await getAuth();
    if (method === "totp") await auth.api.verifyTOTP({ body: { code }, headers: h });
    else await auth.api.verifyBackupCode({ body: { code }, headers: h });
  } catch (err) {
    const c = authErrorCode(err);
    if (c === "ACCOUNT_SUSPENDED") return { status: "error", message: "This account is suspended, so it cannot sign in." };
    if (c === "INVALID_CODE" || c === "INVALID_BACKUP_CODE") {
      return { status: "error", fieldErrors: { code: method === "totp" ? "That code is not correct. Check the time on your device and try again." : "That recovery code is not correct or was already used." } };
    }
    if (c === CODE_ALREADY_USED) return { status: "error", fieldErrors: { code: "That code was already used. Wait for the next code in your authenticator app." } };
    if (c === "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE" || c === "INVALID_TWO_FACTOR_COOKIE") return EXPIRED;
    if (c === "ACCOUNT_TEMPORARILY_LOCKED") {
      return { status: "error", message: "Too many incorrect codes. Two-factor sign-in for this account is paused for 15 minutes." };
    }
    logAdminFailure("two-factor sign-in", err);
    return ADMIN_FAILED;
  }
  (await cookies()).set(SIGNED_IN_HINT_COOKIE, "1", signedInHintOptions());
  redirect(next);
}

// ── Staff security settings ───────────────────────────────────────────

const NOT_READY: FormState = {
  status: "error",
  message: "Two-factor setup is not available yet: the database update for it has not been applied.",
};

function passwordError(err: unknown): FormState | null {
  const c = authErrorCode(err);
  if (c === "INVALID_PASSWORD") return { status: "error", fieldErrors: { password: "The password is incorrect." } };
  if (c === "SESSION_NOT_FRESH") return { status: "error", message: "For your security, sign out and sign in again before changing this." };
  return null;
}

/** Signs out every other device: sessions not refreshed during this action. */
async function revokeOtherSessions(ctx: AdminContext, startedAt: Date): Promise<number> {
  const r = await col(ctx.db, "sessions").deleteMany({ userId: new ObjectId(ctx.viewer.userId), updatedAt: { $lt: startedAt } });
  return r.deletedCount;
}

export async function startTwoFactorSetupAction(_prev: SetupStartState, fd: FormData): Promise<SetupStartState> {
  const password = str(fd, "password");
  if (!password) return { status: "error", fieldErrors: { password: "Enter your password." } };
  const guard = await adminGuard("security.self", "security-settings");
  if (!guard.ok) return guard.error;
  const { viewer, db, h } = guard.ctx;
  if (!(await twoFactorSchemaReady(db))) return NOT_READY;
  if (viewer.twoFactorEnabled) return { status: "error", message: "Two-factor authentication is already on." };
  try {
    const auth = await getAuth();
    const result = await auth.api.enableTwoFactor({ body: { password }, headers: h });
    const uri = "totpURI" in result ? result.totpURI : "";
    const key = setupKeyFromUri(uri);
    if (!key || !("backupCodes" in result)) return ADMIN_FAILED;
    return { status: "success", setup: { key, uri, backupCodes: result.backupCodes } };
  } catch (err) {
    const pe = passwordError(err);
    if (pe) return pe;
    if (authErrorCode(err) === "TOTP_ALREADY_ENABLED") return { status: "error", message: "Two-factor authentication is already on." };
    logAdminFailure("two-factor setup", err);
    return ADMIN_FAILED;
  }
}

export async function confirmTwoFactorSetupAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const code = normalizeTotpCode(str(fd, "code"));
  if (!code) return { status: "error", fieldErrors: { code: "Enter the 6-digit code from your authenticator app." } };
  const guard = await adminGuard("security.self", "security-settings");
  if (!guard.ok) return guard.error;
  const { viewer, db, h } = guard.ctx;
  if (!(await twoFactorSchemaReady(db))) return NOT_READY;
  if (viewer.twoFactorEnabled) return { status: "error", message: "Two-factor authentication is already on." };
  const startedAt = new Date();
  try {
    const auth = await getAuth();
    await auth.api.verifyTOTP({ body: { code }, headers: h });
  } catch (err) {
    const c = authErrorCode(err);
    if (c === "INVALID_CODE") return { status: "error", fieldErrors: { code: "That code is not correct. Check the time on your device and try again." } };
    if (c === CODE_ALREADY_USED) return { status: "error", fieldErrors: { code: "That code was already used. Wait for the next code in your authenticator app." } };
    if (c === "TOTP_NOT_ENABLED") return { status: "error", message: "Start the setup again: enter your password to get a new setup key." };
    logAdminFailure("two-factor confirm", err);
    return ADMIN_FAILED;
  }
  // The plugin replaced this device's session; every other device is signed out.
  const revoked = await revokeOtherSessions(guard.ctx, startedAt);
  await auditStaffAction(guard.ctx, {
    action: "twofactor.enable",
    entity: "users",
    entityId: viewer.userId,
    before: { twoFactorEnabled: false },
    after: { twoFactorEnabled: true, otherSessionsRevoked: revoked },
  });
  // A fresh page load with the new session (the page shows the notice).
  redirect("/admin/security/?enabled=1");
}

export async function regenerateRecoveryCodesAction(_prev: RecoveryCodesState, fd: FormData): Promise<RecoveryCodesState> {
  const password = str(fd, "password");
  if (!password) return { status: "error", fieldErrors: { password: "Enter your password." } };
  const guard = await adminGuard("security.self", "security-settings");
  if (!guard.ok) return guard.error;
  const { viewer, db, h } = guard.ctx;
  if (!(await twoFactorSchemaReady(db))) return NOT_READY;
  if (!viewer.twoFactorEnabled) return { status: "error", message: "Turn on two-factor authentication first." };
  try {
    const auth = await getAuth();
    const result = await auth.api.generateBackupCodes({ body: { password }, headers: h });
    await auditStaffAction(guard.ctx, { action: "twofactor.recovery_codes.regenerate", entity: "users", entityId: viewer.userId });
    return { status: "success", backupCodes: result.backupCodes, message: "New recovery codes are ready. The old codes no longer work." };
  } catch (err) {
    const pe = passwordError(err);
    if (pe) return pe;
    logAdminFailure("recovery codes", err);
    return ADMIN_FAILED;
  }
}

export async function disableTwoFactorAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const password = str(fd, "password");
  if (!password) return { status: "error", fieldErrors: { password: "Enter your password." } };
  const guard = await adminGuard("security.self", "security-settings");
  if (!guard.ok) return guard.error;
  const { viewer, db, h } = guard.ctx;
  if (requiresTwoFactor(viewer.role)) {
    return { status: "error", message: "Administrators must keep two-factor authentication on. You can create new recovery codes instead." };
  }
  if (!(await twoFactorSchemaReady(db))) return NOT_READY;
  if (!viewer.twoFactorEnabled) return { status: "error", message: "Two-factor authentication is already off." };
  const startedAt = new Date();
  try {
    const auth = await getAuth();
    await auth.api.disableTwoFactor({ body: { password }, headers: h });
  } catch (err) {
    const pe = passwordError(err);
    if (pe) return pe;
    logAdminFailure("two-factor disable", err);
    return ADMIN_FAILED;
  }
  const revoked = await revokeOtherSessions(guard.ctx, startedAt);
  await auditStaffAction(guard.ctx, {
    action: "twofactor.disable",
    entity: "users",
    entityId: viewer.userId,
    before: { twoFactorEnabled: true },
    after: { twoFactorEnabled: false, otherSessionsRevoked: revoked },
  });
  redirect("/admin/security/?disabled=1");
}
