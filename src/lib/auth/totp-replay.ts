import "server-only";
import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthMiddleware, getSessionFromCtx, isAPIError } from "better-auth/api";
import { getDb } from "@/lib/db/client";
import { hmacIdentifier } from "@/lib/security/hashing";
import { claimOnce, releaseClaim } from "@/lib/security/rate-limit";

/**
 * TOTP replay protection (D-077). Better Auth accepts a code for the previous,
 * current and next 30-second step and does not remember used codes, so the
 * same code could be accepted twice within about 90 seconds. This plugin runs
 * BEFORE every `/two-factor/verify-totp` call (setup and sign-in) and claims
 * the pair (account, code) once for 3 minutes, longer than any code stays
 * valid. A second use of the same code, sequential or concurrent, is refused
 * before the code is even checked. If the verification then fails (a wrong
 * code, a lock, an expired challenge), the claim is released in the after
 * hook, so only ACCEPTED codes stay claimed: retyping a wrong code still gets
 * "incorrect" and still counts toward the attempt limits.
 *
 * Privacy: only an HMAC of the account id and code is stored (in
 * `rate_limits`, removed automatically). The account is resolved the same way
 * the two-factor plugin does: the signed-in session (setup), or the signed
 * sign-in challenge cookie (second sign-in step).
 */
export const TOTP_CLAIM_SECONDS = 180;
export const CODE_ALREADY_USED = "CODE_ALREADY_USED";

export function totpReplayKey(userId: string, code: string): string {
  return `totp-used:${hmacIdentifier("totp-replay", `${userId}:${code}`)}`;
}

/** Claims made by this request, released by the after hook if verification failed. */
const claims = new WeakMap<object, string>();

export function totpReplayGuard(): BetterAuthPlugin {
  return {
    id: "worthacent-totp-replay-guard",
    hooks: {
      before: [
        {
          matcher: (context) => context.path === "/two-factor/verify-totp",
          handler: createAuthMiddleware(async (ctx) => {
            const code = typeof (ctx.body as { code?: unknown } | undefined)?.code === "string" ? (ctx.body as { code: string }).code.trim() : "";
            if (!/^\d{6}$/.test(code)) return; // the two-factor plugin rejects it
            let userId: string | undefined;
            const session = await getSessionFromCtx(ctx).catch(() => null);
            if (session) userId = session.user.id;
            else {
              const cookie = ctx.context.createAuthCookie("two_factor");
              const identifier = await ctx.getSignedCookie(cookie.name, ctx.context.secret);
              if (identifier) {
                const challenge = await ctx.context.internalAdapter.findVerificationValue(identifier);
                if (challenge && new Date(challenge.expiresAt).getTime() > Date.now()) userId = challenge.value;
              }
            }
            if (!userId) return; // no account: the two-factor plugin refuses the request
            const key = totpReplayKey(userId, code);
            if (!(await claimOnce(await getDb(), key, TOTP_CLAIM_SECONDS))) {
              throw new APIError("UNAUTHORIZED", { code: CODE_ALREADY_USED, message: CODE_ALREADY_USED });
            }
            claims.set(ctx.context, key);
          }),
        },
      ],
      after: [
        {
          matcher: (context) => context.path === "/two-factor/verify-totp",
          handler: createAuthMiddleware(async (ctx) => {
            const key = claims.get(ctx.context);
            if (!key) return;
            claims.delete(ctx.context);
            if (isAPIError(ctx.context.returned)) await releaseClaim(await getDb(), key);
          }),
        },
      ],
    },
  };
}
