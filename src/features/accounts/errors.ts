import "server-only";

/** The Better Auth error code of a thrown APIError, if any. */
export function authErrorCode(err: unknown): string | undefined {
  const body = (err as { body?: { code?: unknown; message?: unknown } } | null)?.body;
  if (typeof body?.code === "string") return body.code;
  if (typeof body?.message === "string" && /^[A-Z_]+$/.test(body.message)) return body.message;
  return undefined;
}

export function isAuthApiError(err: unknown): boolean {
  return typeof err === "object" && err !== null && "body" in err && "status" in err;
}
