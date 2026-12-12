/**
 * Validation for outbound destination URLs (merchant sites, affiliate links, deal links).
 *
 * WorthACent never redirects to a URL taken from a request. Destinations are
 * stored records, and this check runs when a record is written. It rejects:
 * - non-https schemes (javascript:, data:, http:, ...)
 * - embedded credentials (https://user:pass@host)
 * - IP-literal and single-label hosts (localhost, intranet names), which also
 *   limits SSRF exposure if a stored URL is ever fetched server-side
 */

const IPV4 = /^\d{1,3}(?:\.\d{1,3}){3}$/;

export function isSafeDestinationUrl(value: string): boolean {
  if (value.length > 2048) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  if (!host.includes(".")) return false;
  if (IPV4.test(host) || host.startsWith("[")) return false;
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return false;
  return true;
}
