import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatRelativeTime } from "@/lib/format";
import { DEFAULT_MARKET } from "@/config/market";
import { clientIpFromForwardedFor, normalizeIpForRateLimit } from "@/lib/security/client-ip";
import { GUEST_VOTE_LIMITS, guestVoteRateLimitRules } from "@/features/verification/vote-rate-limit";

describe("America/New_York display with daylight saving time", () => {
  it("is the configured default", () => {
    expect(DEFAULT_MARKET.displayTimeZone).toBe("America/New_York");
  });
  it("uses EST in winter and EDT in summer", () => {
    expect(formatDateTime(new Date("2026-12-12T06:39:00Z"))).toBe("Dec 12, 2026, 1:39 AM EST");
    expect(formatDateTime(new Date("2026-07-04T16:00:00Z"))).toBe("Jul 4, 2026, 12:00 PM EDT");
  });
  it("handles the spring-forward transition (2026-03-08 02:00 EST → 03:00 EDT)", () => {
    expect(formatDateTime(new Date("2026-03-08T06:59:00Z"))).toBe("Mar 8, 2026, 1:59 AM EST");
    expect(formatDateTime(new Date("2026-03-08T07:00:00Z"))).toBe("Mar 8, 2026, 3:00 AM EDT");
  });
  it("handles the fall-back transition (2026-11-01 02:00 EDT → 01:00 EST)", () => {
    expect(formatDateTime(new Date("2026-11-01T05:30:00Z"))).toBe("Nov 1, 2026, 1:30 AM EDT");
    expect(formatDateTime(new Date("2026-11-01T06:30:00Z"))).toBe("Nov 1, 2026, 1:30 AM EST");
  });
  it("shifts the calendar date near midnight UTC", () => {
    expect(formatDate(new Date("2026-12-13T04:59:00Z"))).toBe("Dec 12, 2026");
    expect(formatDate(new Date("2026-12-13T05:00:00Z"))).toBe("Dec 13, 2026");
  });
});

describe("relative timestamps", () => {
  const now = new Date("2026-12-12T12:00:00Z");
  const ago = (ms: number) => new Date(now.getTime() - ms);
  it("formats past times", () => {
    expect(formatRelativeTime(ago(10_000), now)).toBe("just now");
    expect(formatRelativeTime(ago(60_000), now)).toBe("1 minute ago");
    expect(formatRelativeTime(ago(5 * 60_000), now)).toBe("5 minutes ago");
    expect(formatRelativeTime(ago(2 * 3_600_000), now)).toBe("2 hours ago");
    expect(formatRelativeTime(ago(3 * 86_400_000), now)).toBe("3 days ago");
  });
  it("formats future times (e.g. expirations)", () => {
    expect(formatRelativeTime(new Date(now.getTime() + 4 * 86_400_000), now)).toBe("in 4 days");
  });
  it("falls back to an absolute US date after 30 days", () => {
    expect(formatRelativeTime(ago(47 * 86_400_000), now)).toBe("Oct 26, 2026");
  });
});

describe("client IP from X-Forwarded-For (trusted proxy hops)", () => {
  it("ignores forwarded headers entirely when no proxy is trusted", () => {
    expect(clientIpFromForwardedFor("203.0.113.9", 0)).toBeUndefined();
    expect(clientIpFromForwardedFor("203.0.113.9", Number.NaN)).toBeUndefined();
  });
  it("takes the entry appended by the trusted proxy and ignores spoofed entries to its left", () => {
    // The client sent a forged "1.1.1.1"; the trusted proxy appended the real address.
    expect(clientIpFromForwardedFor("1.1.1.1, 203.0.113.9", 1)).toBe("203.0.113.9");
    expect(clientIpFromForwardedFor("1.1.1.1, 203.0.113.9, 10.0.0.2", 2)).toBe("203.0.113.9");
  });
  it("rejects chains shorter than the proxy count, garbage and oversized headers", () => {
    expect(clientIpFromForwardedFor("203.0.113.9", 2)).toBeUndefined();
    expect(clientIpFromForwardedFor("not-an-ip", 1)).toBeUndefined();
    expect(clientIpFromForwardedFor("", 1)).toBeUndefined();
    expect(clientIpFromForwardedFor(null, 1)).toBeUndefined();
    expect(clientIpFromForwardedFor(`${"1.1.1.1,".repeat(400)}203.0.113.9`, 1)).toBeUndefined();
  });
  it("normalizes ports, IPv4-mapped IPv6, and reduces IPv6 to its /64", () => {
    expect(normalizeIpForRateLimit("203.0.113.9:5678")).toBe("203.0.113.9");
    expect(normalizeIpForRateLimit("::ffff:203.0.113.9")).toBe("203.0.113.9");
    expect(normalizeIpForRateLimit("[2001:db8:abcd:12:1:2:3:4]:443")).toBe("2001:db8:abcd:12::/64");
    expect(normalizeIpForRateLimit("2001:db8:abcd:12::99")).toBe("2001:db8:abcd:12::/64");
    expect(normalizeIpForRateLimit("2001:DB8:ABCD:0012:0000:0000:0000:0001")).toBe("2001:db8:abcd:12::/64");
    expect(normalizeIpForRateLimit("::1")).toBe("0:0:0:0::/64");
    expect(normalizeIpForRateLimit("999.1.1.1")).toBeUndefined();
  });
});

describe("guest vote rate-limit keys", () => {
  const secret = "unit-test-secret-0123456789abcdef0123456789";
  const now = new Date("2026-12-12T12:00:00Z");
  it("contain no raw session ID or IP", () => {
    const rules = guestVoteRateLimitRules({ anonymousSessionId: "sess-abc", clientIp: "203.0.113.9" }, now, secret);
    expect(rules).toHaveLength(GUEST_VOTE_LIMITS.session.length + GUEST_VOTE_LIMITS.ip.length);
    for (const r of rules) {
      expect(r.key).not.toContain("sess-abc");
      expect(r.key).not.toContain("203.0.113.9");
      expect(r.windowSeconds).toBeLessThanOrEqual(86_400);
    }
  });
  it("IP keys rotate daily, so they cannot be linked across days", () => {
    const ipKey = (d: Date) => guestVoteRateLimitRules({ anonymousSessionId: "s", clientIp: "203.0.113.9" }, d, secret).find((r) => r.key.startsWith("vote-ip60:"))!.key;
    expect(ipKey(now)).toBe(ipKey(new Date("2026-12-12T23:59:59Z")));
    expect(ipKey(now)).not.toBe(ipKey(new Date("2026-12-13T00:00:00Z")));
  });
  it("adds no IP rules when no trusted IP is available", () => {
    const rules = guestVoteRateLimitRules({ anonymousSessionId: "s" }, now, secret);
    expect(rules.every((r) => r.key.startsWith("vote-s"))).toBe(true);
  });
});
