import "server-only";
import { isIP } from "node:net";

/**
 * Client IP resolution for ABUSE PREVENTION ONLY (approved 2026-12-12, D-023).
 * The result must only be HMAC-hashed into short-lived rate-limit keys. It is
 * never stored raw, logged, or used for analytics, advertising or profiling.
 *
 * Trust model (verified against Next.js 16.5 source and docs):
 * - Next.js does not expose the socket address to route code. `request.ip`
 *   was removed in v15, and the docs say the hosting provider supplies it.
 * - `next start` sets `x-forwarded-for` to the socket address only when the
 *   header is ABSENT. It never appends. Without a proxy, the header may
 *   therefore be fully client-controlled.
 * - So the IP is used only when TRUSTED_PROXY_HOPS ≥ 1: the number of reverse
 *   proxies in front of the app that each append the address they received
 *   from. The client IP is the entry that many positions from the right.
 *   Anything further left could be forged by the client and is ignored.
 * - TRUSTED_PROXY_HOPS = 0 (the default) means no IP is used at all. Rate
 *   limiting then falls back to session-only. This must be verified on
 *   Hostinger before it is enabled (docs/DEPLOYMENT_GUIDE.md).
 */
export function clientIpFromForwardedFor(header: string | null | undefined, trustedProxyHops: number): string | undefined {
  if (!header || !Number.isInteger(trustedProxyHops) || trustedProxyHops < 1) return undefined;
  if (header.length > 2048) return undefined;
  const parts = header.split(",").map((p) => p.trim()).filter(Boolean);
  // A chain shorter than the configured proxy count means a misconfiguration or a forged header.
  if (parts.length < trustedProxyHops) return undefined;
  return normalizeIpForRateLimit(parts[parts.length - trustedProxyHops]);
}

/**
 * Validates an address and reduces it to the unit used for rate limiting:
 * - IPv4 (including IPv4-mapped IPv6): the full address
 * - IPv6: the /64 prefix (one subscriber usually controls a whole /64, so
 *   rotating within it must not reset limits)
 * Returns undefined for anything that is not a valid IP.
 */
export function normalizeIpForRateLimit(raw: string): string | undefined {
  let ip = raw.trim();
  // "[2001:db8::1]:443" -> "2001:db8::1"
  const bracketed = /^\[([^\]]+)\](?::\d+)?$/.exec(ip);
  if (bracketed) ip = bracketed[1];
  // "203.0.113.9:5678" -> "203.0.113.9"
  const v4WithPort = /^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/.exec(ip);
  if (v4WithPort) ip = v4WithPort[1];
  // Drop an IPv6 zone index ("fe80::1%eth0").
  ip = ip.replace(/%.*$/, "");

  const lower = ip.toLowerCase();
  if (lower.startsWith("::ffff:") && isIP(lower.slice(7)) === 4) ip = lower.slice(7);

  const version = isIP(ip);
  if (version === 4) return ip;
  if (version === 6) return ipv6Prefix64(ip);
  return undefined;
}

function ipv6Prefix64(ip: string): string | undefined {
  if (ip.includes(".")) return undefined; // embedded IPv4 forms other than ::ffff: are not expected here
  const [head, tail = ""] = ip.toLowerCase().split("::");
  const h = head ? head.split(":") : [];
  const t = ip.includes("::") && tail ? tail.split(":") : [];
  const missing = 8 - h.length - t.length;
  if (!ip.includes("::") && h.length !== 8) return undefined;
  const groups = [...h, ...Array<string>(Math.max(0, missing)).fill("0"), ...t];
  if (groups.length !== 8) return undefined;
  return `${groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(":")}::/64`;
}
