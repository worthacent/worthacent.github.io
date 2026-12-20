import "server-only";
import { betterAuth } from "better-auth/minimal";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { nextCookies } from "better-auth/next-js";
import { APIError } from "better-auth/api";
import { twoFactor } from "better-auth/plugins/two-factor";
import { ObjectId } from "mongodb";
import { getDb, getMongoClient } from "@/lib/db/client";
import { getAuthEnv } from "@/lib/env";
import { sendEmail } from "@/lib/email/transport";
import { existingAccountEmail, passwordChangedEmail, resetPasswordEmail, tokenLink, verificationEmail } from "@/lib/email/templates";
import { PASSWORD_MAX, PASSWORD_MIN } from "@/features/accounts/schemas";
import { isStaff } from "./roles";
import { summarizeUserAgent } from "./user-agent";
import { redactForLog } from "./log";
import { withoutIndexBuilds } from "./no-index-db";
import { totpReplayGuard } from "./totp-replay";

/**
 * Better Auth 1.7.30 configuration (D-071). Approved by the owner on 2026-12-16.
 *
 * Surface: NO HTTP auth endpoint is mounted. The app calls `auth.api.*` only
 * from its own Server Actions, which Next.js protects with POST-only and an
 * Origin/Host check, and which add our own origin check and rate limits
 * (lib/auth/guards.ts). The client never talks to Better Auth directly.
 *
 * Privacy, verified against the library source:
 * - IP tracking is disabled, so sessions store ipAddress "" (the validator
 *   only accepts an empty value) and the built-in limiter, which would key
 *   on the raw IP, is not used. Rate limits are our own HMAC-keyed counters.
 * - The raw User-Agent is replaced with a coarse device label.
 * - Verification and reset tokens are stored hashed (storeIdentifier).
 * - Telemetry is off, and lib/env.ts refuses BETTER_AUTH_TELEMETRY.
 * - The logger drops extra arguments and redacts email addresses.
 */

export const SESSION_COOKIE_PREFIX = "wac";
export const TWO_FACTOR_COLLECTION = "two_factors";
export const SESSION_MAX_AGE_SECONDS = 7 * 86_400;

async function isSuspended(userId: unknown): Promise<boolean> {
  const id = String(userId ?? "");
  if (!ObjectId.isValid(id) || id.length !== 24) return false;
  const user = await (await getDb()).collection("users").findOne({ _id: new ObjectId(id) }, { projection: { status: 1 } });
  return user?.status === "suspended";
}

async function createAuth() {
  const env = getAuthEnv();
  const client = await getMongoClient();
  const db = await getDb();

  return betterAuth({
    appName: "WorthACent",
    baseURL: env.baseURL,
    secret: env.secret,
    trustedOrigins: [env.origin],
    // Index builds are ours alone (see no-index-db.ts).
    database: mongodbAdapter(withoutIndexBuilds(db), { client }),
    telemetry: { enabled: false },
    rateLimit: { enabled: false },
    logger: {
      level: "warn",
      log: (level, message) => {
        const line = `[auth] ${redactForLog(String(message))}`;
        if (level === "error") console.error(line);
        else console.warn(line);
      },
    },
    user: {
      modelName: "users",
      additionalFields: {
        // input: false means sign-up and profile updates can never set it.
        role: { type: "string", required: false, defaultValue: "user", input: false },
        // Phase 8C (D-079): "suspended" is set only by staff (/admin/users/). No default,
        // so accounts that were never suspended carry no status field at all.
        status: { type: "string", required: false, input: false },
      },
      changeEmail: { enabled: false },
      deleteUser: {
        enabled: true,
        beforeDelete: async (user) => {
          // Staff accounts are demoted with the role CLI before they can be deleted,
          // so the site can never lose its last administrator by accident.
          if (isStaff((user as { role?: unknown }).role)) {
            throw new APIError("FORBIDDEN", { message: "STAFF_ACCOUNT" });
          }
        },
        afterDelete: async (user) => {
          const { deleteCommunityDataForUser } = await import("@/features/accounts/cleanup");
          await deleteCommunityDataForUser(await getDb(), user.id);
        },
      },
    },
    session: {
      modelName: "sessions",
      expiresIn: SESSION_MAX_AGE_SECONDS,
      updateAge: 86_400,
      // Every request checks the database, so a revoked session stops working at once.
      cookieCache: { enabled: false },
    },
    account: {
      modelName: "accounts",
      accountLinking: { enabled: false },
    },
    verification: {
      modelName: "verifications",
      storeIdentifier: "hashed",
    },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      autoSignIn: false,
      minPasswordLength: PASSWORD_MIN,
      maxPasswordLength: PASSWORD_MAX,
      resetPasswordTokenExpiresIn: 3600,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }) => {
        const mail = resetPasswordEmail(user.name, tokenLink(env.baseURL, "/reset-password/", token));
        await sendEmail({ to: user.email, ...mail });
      },
      onPasswordReset: async ({ user }) => {
        await sendEmail({ to: user.email, ...passwordChangedEmail(user.name) }).catch((err: unknown) => {
          console.warn(`[auth] password-changed notice not sent: ${err instanceof Error ? err.message : "error"}`);
        });
      },
      onExistingUserSignUp: async ({ user }) => {
        const mail = existingAccountEmail(user.name, `${env.baseURL}/login/`, `${env.baseURL}/forgot-password/`);
        await sendEmail({ to: user.email, ...mail });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: false,
      expiresIn: 24 * 3600,
      sendVerificationEmail: async ({ user, token }) => {
        const mail = verificationEmail(user.name, tokenLink(env.baseURL, "/verify-email/", token));
        await sendEmail({ to: user.email, ...mail });
      },
    },
    advanced: {
      cookiePrefix: SESSION_COOKIE_PREFIX,
      useSecureCookies: env.secureCookies,
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure: env.secureCookies, path: "/" },
      ipAddress: { disableIpTracking: true },
    },
    databaseHooks: {
      user: {
        create: {
          // Defence in depth: whatever reaches the adapter, a new account is a plain member.
          before: async (user) => ({ data: { ...user, role: "user" } }),
        },
        update: {
          before: async (data) => {
            // Role and suspension are changed only by our own staff code, never through the auth API.
            const { role: _ignored, status: _status, suspendedAt: _at, suspendedBy: _by, suspensionReason: _why, ...rest } = data as Record<string, unknown>;
            void [_ignored, _status, _at, _by, _why];
            return { data: rest };
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            // A suspended account cannot start a session (D-079). Suspension also deletes
            // existing sessions, and getViewer ignores a suspended account.
            if (await isSuspended(session.userId)) throw new APIError("FORBIDDEN", { message: "ACCOUNT_SUSPENDED", code: "ACCOUNT_SUSPENDED" });
            return { data: { ...session, ipAddress: "", userAgent: summarizeUserAgent(session.userAgent) } };
          },
        },
        update: {
          before: async (session) => {
            const { ipAddress: _ip, userAgent: _ua, ...rest } = session as Record<string, unknown>;
            void _ip;
            void _ua;
            return { data: rest };
          },
        },
      },
    },
    plugins: [
      /*
       * Authenticator-app two-factor sign-in (D-074). Secrets and recovery
       * codes are stored encrypted with the auth secret. "Trust this device"
       * is never offered (no trustDevice flag is ever sent), so every sign-in
       * of a 2FA account asks for a code. A sign-in challenge allows 5 codes;
       * 10 consecutive failures lock the account's 2FA for 15 minutes.
       */
      twoFactor({
        issuer: "WorthACent",
        twoFactorTable: TWO_FACTOR_COLLECTION,
        twoFactorCookieMaxAge: 600,
        backupCodeOptions: { amount: 10, length: 10, storeBackupCodes: "encrypted" },
      }),
      // Refuses a TOTP code that was already accepted (D-077).
      totpReplayGuard(),
      // nextCookies must be the last plugin.
      nextCookies(),
    ],
  });
}

export type Auth = Awaited<ReturnType<typeof createAuth>>;

const g = globalThis as typeof globalThis & { __worthacentAuth?: Promise<Auth> };

/** One Better Auth instance per process (reuses the shared MongoClient). */
export function getAuth(): Promise<Auth> {
  if (!g.__worthacentAuth) {
    g.__worthacentAuth = createAuth().catch((err: unknown) => {
      g.__worthacentAuth = undefined;
      throw err;
    });
  }
  return g.__worthacentAuth;
}

/** Test-only. */
export function resetAuthForTests(): void {
  g.__worthacentAuth = undefined;
}
