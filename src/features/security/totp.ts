/**
 * Helpers for the authenticator setup screen. The setup key is the base32
 * secret from the otpauth URI, shown in groups of four so it can be typed
 * into an authenticator app (no QR-code library is used).
 */
export function setupKeyFromUri(uri: string): string | null {
  try {
    const url = new URL(uri);
    if (url.protocol !== "otpauth:") return null;
    const secret = url.searchParams.get("secret");
    return secret && /^[A-Z2-7]+=*$/i.test(secret) ? secret.replace(/=+$/, "").toUpperCase() : null;
  } catch {
    return null;
  }
}

export function groupKey(key: string): string {
  return key.replace(/(.{4})(?=.)/g, "$1 ");
}

/** Six digits, spaces and dashes ignored. */
export function normalizeTotpCode(input: string): string | null {
  const code = input.replace(/[\s-]/g, "");
  return /^\d{6}$/.test(code) ? code : null;
}

/** Recovery codes look like "abcde-12345" (letters and digits, case-sensitive). */
export function normalizeRecoveryCode(input: string): string | null {
  const raw = input.trim().replace(/\s+/g, "");
  const m = /^([A-Za-z0-9]{5})-?([A-Za-z0-9]{5})$/.exec(raw);
  return m ? `${m[1]}-${m[2]}` : null;
}
