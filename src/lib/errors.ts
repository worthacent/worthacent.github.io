/**
 * Removes credentials from text before it is logged or shown.
 * Covers URIs with embedded user:password and any literal secret values passed in.
 */
export function redactSecrets(text: string, secrets: Array<string | undefined> = []): string {
  let out = text;
  for (const s of secrets) {
    if (s && s.length >= 4) out = out.split(s).join("[REDACTED]");
  }
  // scheme://user:pass@host  ->  scheme://[REDACTED]@host
  out = out.replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, "$1[REDACTED]@");
  return out;
}

/** Generic, safe message for an unknown error (no stack, credentials redacted). */
export function safeErrorMessage(err: unknown, secrets: Array<string | undefined> = []): string {
  const raw = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  return redactSecrets(raw, secrets);
}
