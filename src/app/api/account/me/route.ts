import { unstable_rethrow } from "next/navigation";
import { getViewerFromHeaders } from "@/lib/auth/viewer";
import { hasRole } from "@/lib/auth/roles";
import { safeErrorMessage } from "@/lib/errors";
import { SIGNED_IN_HINT_COOKIE } from "@/features/accounts/hint-cookie";

const PRIVATE = { "Cache-Control": "private, no-store", Vary: "Cookie" };

/**
 * GET /api/account/me/ : who is signed in, for the header of static pages.
 * Returns only the display name, whether staff tools apply and whether the
 * email is confirmed. Never the email address, id or session details.
 */
export async function GET(request: Request) {
  try {
    const viewer = await getViewerFromHeaders(request.headers);
    if (!viewer) {
      const headers = new Headers(PRIVATE);
      // The session ended: drop the hint so the page stops asking.
      headers.append("Set-Cookie", `${SIGNED_IN_HINT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`);
      return Response.json({ user: null }, { headers });
    }
    return Response.json(
      { user: { displayName: viewer.name, staff: hasRole(viewer.role, "moderator"), emailVerified: viewer.emailVerified } },
      { headers: PRIVATE },
    );
  } catch (err) {
    unstable_rethrow(err); // let Next.js control-flow signals (prerender bail-out) through
    console.error("[account-me]", safeErrorMessage(err));
    return Response.json({ user: null, error: "unavailable" }, { status: 503, headers: PRIVATE });
  }
}
