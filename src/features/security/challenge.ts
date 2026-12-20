import "server-only";
import { cookies } from "next/headers";
import { SESSION_COOKIE_PREFIX } from "@/lib/auth/auth";
import { getAuthEnv } from "@/lib/env";

/**
 * Better Auth's signed, httpOnly challenge cookie, set when an account with
 * two-factor authentication enters the correct password. Its value never
 * leaves the server (this module is not a Server Action).
 */
export async function twoFactorChallengeCookie(): Promise<string | undefined> {
  const jar = await cookies();
  const name = `${SESSION_COOKIE_PREFIX}.two_factor`;
  return jar.get(`__Secure-${name}`)?.value ?? (getAuthEnv().secureCookies ? undefined : jar.get(name)?.value);
}
