/**
 * Redacts personal data and secrets from a log line: email addresses, long
 * token-like strings and URLs with query strings or fragments.
 */
export function redactForLog(message: string): string {
  return message
    .slice(0, 500)
    .replace(/[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+/g, "[email]")
    .replace(/https?:\/\/\S+/g, (url) => url.replace(/[?#].*$/, "?[redacted]"))
    .replace(/\b[A-Za-z0-9_-]{24,}\b/g, "[token]");
}
