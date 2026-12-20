/**
 * Phase 8C (D-079): pure helpers behind moderation, users and affiliate links.
 */
import { describe, expect, it } from "vitest";
import { composeReason, REVIEW_REJECT_REASONS, SUBMISSION_REJECT_REASONS } from "@/features/admin/moderation/reasons";
import { buildAffiliateUrl, checkAffiliateDestination, parseTrackingParams, splitAffiliateUrl } from "@/features/admin/affiliates/repository";
import { canManageAccount } from "@/features/admin/users/repository";
import { payloadChanges } from "@/features/submissions/repository";
import { AFFILIATE_NETWORK_HOSTS } from "@/config/affiliate-networks";
import { LIMITS } from "@/lib/auth/guards";

describe("rejection and removal reasons", () => {
  it("uses the preset sentence, adds details, and requires text for Other", () => {
    expect(composeReason(SUBMISSION_REJECT_REASONS, "duplicate", "")).toEqual({ ok: true, reason: "This offer is already listed on WorthACent." });
    expect(composeReason(SUBMISSION_REJECT_REASONS, "details", "  The  end date\nis missing. ")).toEqual({ ok: true, reason: "Important details are missing or unclear. The end date is missing." });
    expect(composeReason(REVIEW_REJECT_REASONS, "other", "too short").ok).toBe(false);
    expect(composeReason(REVIEW_REJECT_REASONS, "other", "Mentions an employee by full name.")).toEqual({ ok: true, reason: "Mentions an employee by full name." });
    expect(composeReason(REVIEW_REJECT_REASONS, "not-a-preset", "whatever text here").ok).toBe(false);
  });

  it("keeps every composed reason within the stored 2000-character limit and at least 10 characters", () => {
    for (const p of [...SUBMISSION_REJECT_REASONS, ...REVIEW_REJECT_REASONS]) {
      const r = composeReason(p.value === "other" ? REVIEW_REJECT_REASONS : SUBMISSION_REJECT_REASONS.some((x) => x.value === p.value) ? SUBMISSION_REJECT_REASONS : REVIEW_REJECT_REASONS, p.value, "x".repeat(5000));
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.reason.length).toBeGreaterThanOrEqual(10);
      if (r.ok) expect(r.reason.length).toBeLessThanOrEqual(2000);
    }
  });
});

describe("edit-before-approve audit diff", () => {
  it("lists only changed fields, including added and removed ones", () => {
    expect(payloadChanges({ title: "A", code: "X1", minSpend: 500 }, { title: "A", code: "X2", expiresAt: "2027-01-01T23:59:59.000Z" })).toEqual({
      before: { code: "X1", expiresAt: null, minSpend: 500 },
      after: { code: "X2", expiresAt: "2027-01-01T23:59:59.000Z", minSpend: null },
    });
    expect(payloadChanges({ labels: ["Clearance"] }, { labels: ["Clearance"] })).toBeNull();
  });
});

describe("who manages whom", () => {
  it("administrators manage lower ranks; nobody manages a super administrator", () => {
    expect(canManageAccount("admin", "user")).toBe(true);
    expect(canManageAccount("admin", "editor")).toBe(true);
    expect(canManageAccount("admin", "admin")).toBe(false);
    expect(canManageAccount("super_admin", "admin")).toBe(true);
    expect(canManageAccount("super_admin", "super_admin")).toBe(false);
    expect(canManageAccount("moderator", "user")).toBe(false);
    expect(canManageAccount("editor", "user")).toBe(false);
    expect(canManageAccount("user", "user")).toBe(false);
  });
});

describe("affiliate destinations", () => {
  it("starts with no approved network hosts (owner decision O-9)", () => {
    expect(AFFILIATE_NETWORK_HOSTS).toEqual([]);
  });

  it("parses tracking parameters strictly", () => {
    expect(parseTrackingParams("utm_source=worthacent\n\nsub.id = 42\nflag")).toEqual({ ok: true, params: [["utm_source", "worthacent"], ["sub.id", "42"], ["flag", ""]] });
    expect(parseTrackingParams("a=1\na=2").ok).toBe(false);
    expect(parseTrackingParams("bad key=1").ok).toBe(false);
    expect(parseTrackingParams(Array.from({ length: 21 }, (_, i) => `k${i}=v`).join("\n")).ok).toBe(false);
    expect(parseTrackingParams(`k=${"v".repeat(201)}`).ok).toBe(false);
  });

  it("joins and splits links and parameters without losing values", () => {
    const url = buildAffiliateUrl("https://www.shop.example/r?ref=1#top", [["ref", "2"], ["q", "a b&c"]])!;
    expect(url).toBe("https://www.shop.example/r?ref=2&q=a+b%26c#top");
    expect(buildAffiliateUrl("not a url", [])).toBeNull();
    const split = splitAffiliateUrl(url);
    expect(split.params).toBe("ref=2\nq=a b&c");
    expect(buildAffiliateUrl(split.base, parseTrackingParams(split.params).ok ? (parseTrackingParams(split.params) as { params: [string, string][] }).params : [])).toBe(url);
  });

  it("accepts only https public hosts on the merchant's domain or an approved network host", () => {
    const ok = (u: string, hosts: string[] = []) => checkAffiliateDestination(u, "shop.example", hosts).ok;
    expect(ok("https://shop.example/x")).toBe(true);
    expect(ok("https://www.shop.example/x")).toBe(true);
    expect(ok("https://deals.shop.example/x")).toBe(true);
    expect(ok("https://evilshop.example/x")).toBe(false);
    expect(ok("https://shop.example.evil.example/x")).toBe(false);
    expect(ok("javascript:alert(1)")).toBe(false);
    expect(ok("https://localhost/x")).toBe(false);
    expect(ok("https://[::1]/x")).toBe(false);
    expect(ok("https://track.net.example/c", ["track.net.example"])).toBe(true);
    expect(ok("https://other.net.example/c", ["track.net.example"])).toBe(false);
    expect(checkAffiliateDestination("https://shop.example/x", undefined).ok).toBe(false);
  });
});

describe("rate limits added in 8C", () => {
  it("limits review reports per member per day", () => {
    expect(LIMITS["report-review"]).toEqual({ user: [20, 86_400] });
  });
});
