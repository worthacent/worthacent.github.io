/**
 * "Signed-in hint" cookie (D-071): the value is always "1" and carries no
 * identity. It only tells the static page shell that it is worth asking
 * /api/account/me/ who is signed in, so guests never trigger that request.
 * The real session is the httpOnly Better Auth cookie, checked on the server.
 */
export const SIGNED_IN_HINT_COOKIE = "wac_signed_in";

export function signedInHintOptions() {
  return {
    httpOnly: false,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production" || (process.env.BETTER_AUTH_URL ?? "").startsWith("https://"),
    path: "/",
    maxAge: 7 * 86_400,
  };
}

export function hasSignedInHint(cookieString: string): boolean {
  return new RegExp(`(?:^|;\\s*)${SIGNED_IN_HINT_COOKIE}=1(?:;|$)`).test(cookieString);
}
