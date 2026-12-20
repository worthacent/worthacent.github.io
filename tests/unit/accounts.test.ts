/**
 * Phase 7 (D-071): account and community rules that need no database.
 */
import { describe, expect, it } from "vitest";
import {
  deleteAccountSchema,
  displayNameSchema,
  loginSchema,
  passwordProblem,
  registerSchema,
  resetSchema,
  safeNextPath,
} from "@/features/accounts/schemas";
import {
  couponSubmissionSchema,
  dealSubmissionSchema,
  linkMatchesStoreDomain,
  moderationDecisionSchema,
  offerDedupeKey,
  parseDollarsToCents,
  reviewSubmissionSchema,
} from "@/features/submissions/schemas";
import { hasRole, isRole } from "@/lib/auth/roles";
import { summarizeUserAgent } from "@/lib/auth/user-agent";
import { redactForLog } from "@/lib/auth/log";
import { isAllowedOrigin, limitRules } from "@/lib/auth/guards";
import { assertAuthTelemetryDisabled, getEmailEnv, EnvError } from "@/lib/env";
import { tokenLink, verificationEmail, resetPasswordEmail } from "@/lib/email/templates";
import { hasSignedInHint } from "@/features/accounts/hint-cookie";

const NOW = new Date("2026-12-16T12:00:00Z");

describe("account form rules", () => {
  it("rejects short, common and email-equal passwords", () => {
    expect(passwordProblem("short")).toMatch(/at least 10/);
    expect(passwordProblem("password123")).toMatch(/too common/);
    expect(passwordProblem("aaaaaaaaaaaa")).toMatch(/too common/);
    expect(passwordProblem("jane.doe@example.com", { email: "jane.doe@example.com" })).toMatch(/email/);
    expect(passwordProblem("x".repeat(129))).toMatch(/at most 128/);
    expect(passwordProblem("correct horse battery")).toBeUndefined();
  });

  it("normalizes display names and refuses reserved or email-like names", () => {
    expect(displayNameSchema.parse("  Jane   Doe ")).toBe("Jane Doe");
    for (const bad of ["a", "Admin", "WorthACent Team", "Moderator Jo", "jo@example.com", "<script>", "x".repeat(41)]) {
      expect(displayNameSchema.safeParse(bad).success, bad).toBe(false);
    }
  });

  it("lower-cases emails and never accepts a role on registration", () => {
    const r = registerSchema.parse({ name: "Jane", email: " Jane@Example.COM ", password: "a long passphrase", role: "admin" } as never);
    expect(r.email).toBe("jane@example.com");
    expect("role" in r).toBe(false);
    expect(loginSchema.safeParse({ email: "nope", password: "x", remember: true }).success).toBe(false);
  });

  it("requires matching passwords on reset and DELETE to delete", () => {
    const token = "a".repeat(32);
    expect(resetSchema.safeParse({ token, password: "a long passphrase", confirm: "different passphrase" }).success).toBe(false);
    expect(resetSchema.safeParse({ token: "bad token!", password: "a long passphrase", confirm: "a long passphrase" }).success).toBe(false);
    expect(resetSchema.safeParse({ token, password: "a long passphrase", confirm: "a long passphrase" }).success).toBe(true);
    expect(deleteAccountSchema.safeParse({ password: "x", confirm: "delete" }).success).toBe(false);
    expect(deleteAccountSchema.safeParse({ password: "x", confirm: "DELETE" }).success).toBe(true);
  });

  it("only follows internal ?next= paths (no open redirect)", () => {
    expect(safeNextPath("/account/saved/")).toBe("/account/saved/");
    for (const bad of ["https://evil.example/", "//evil.example/", "/\\evil.example", "javascript:alert(1)", "/login/", "/reset-password/", "/a\u0000b", 42, undefined]) {
      expect(safeNextPath(bad)).toBe("/account/");
    }
  });
});

describe("submission rules (§18, Q-1)", () => {
  const coupon = { store: "example-store", offerUrl: "https://shop.example.com/deals", code: "SAVE10", discountType: "percent", title: "10% off sitewide", expiresAt: "", description: "", minSpend: "", restrictions: "", products: "", evidence: "" };

  it("validates the coupon form like WorthEPenny's required fields", () => {
    expect(couponSubmissionSchema(NOW).safeParse(coupon).success).toBe(true);
    for (const [k, v] of [["offerUrl", "http://shop.example.com"], ["offerUrl", "https://user:pw@example.com"], ["discountType", ""], ["title", "x"], ["code", "has space"], ["expiresAt", "2026-12-01"], ["expiresAt", "2026-02-30"]] as const) {
      expect(couponSubmissionSchema(NOW).safeParse({ ...coupon, [k]: v }).success, `${k}=${v}`).toBe(false);
    }
    const parsed = couponSubmissionSchema(NOW).parse({ ...coupon, minSpend: "$1,250.50", code: "" });
    expect(parsed.minSpend).toBe(125050);
    expect(parsed.code).toBeUndefined();
  });

  const deal = { store: "example-store", title: "Great blender deal", reasons: "Lowest price I have seen", link: "https://www.example.com/p/blender", productName: "Blender 3000", introduction: "A strong kitchen blender.", discountType: "sale", originalPrice: "99.99", salePrice: "59.99", promoCode: "", startsAt: "", expiresAt: "", details: "", labels: ["Clearance"], customLabels: "" };

  it("validates the hot-deal form and keeps Hot and Editor's Pick staff-only", () => {
    expect(dealSubmissionSchema(NOW).parse(deal).labels).toEqual(["Clearance"]);
    expect(dealSubmissionSchema(NOW).safeParse({ ...deal, salePrice: "" }).success).toBe(false);
    expect(dealSubmissionSchema(NOW).safeParse({ ...deal, originalPrice: "50" }).success).toBe(false);
    expect(dealSubmissionSchema(NOW).safeParse({ ...deal, labels: [] }).success).toBe(false);
    expect(dealSubmissionSchema(NOW).parse({ ...deal, labels: ["Hot", "Editor's Pick", "Bundle"] }).labels).toEqual(["Bundle"]);
    for (const custom of ["Hot", "editors pick", "Editor's Pick", "Staff Pick", "Verified", "a, b, c"]) {
      expect(dealSubmissionSchema(NOW).safeParse({ ...deal, customLabels: custom }).success, custom).toBe(false);
    }
    expect(dealSubmissionSchema(NOW).parse({ ...deal, customLabels: "Back to School" }).labels).toEqual(["Clearance", "Back to School"]);
  });

  it("requires offer links on the store's own site", () => {
    expect(linkMatchesStoreDomain("https://www.example.com/x", "example.com")).toBe(true);
    expect(linkMatchesStoreDomain("https://shop.example.com/x", "example.com")).toBe(true);
    expect(linkMatchesStoreDomain("https://example.com.evil.net/x", "example.com")).toBe(false);
    expect(linkMatchesStoreDomain("https://notexample.com/x", "example.com")).toBe(false);
    expect(linkMatchesStoreDomain("https://example.com/x", undefined)).toBe(false);
  });

  it("builds duplicate keys from store + code, title or link", () => {
    expect(offerDedupeKey("coupon", "s1", { code: "save 10", url: "https://a.com" })).toBe("c:s1:code:SAVE10");
    expect(offerDedupeKey("coupon", "s1", { url: "https://a.com", title: "20% Off!" })).toBe(offerDedupeKey("coupon", "s1", { url: "https://b.com", title: "20% off" }));
    expect(offerDedupeKey("deal", "s1", { url: "https://www.A.com/p/1/?utm=x#y" })).toBe("d:s1:url:a.com/p/1");
  });

  it("parses money safely", () => {
    expect(parseDollarsToCents("19.99")).toBe(1999);
    expect(parseDollarsToCents("")).toBeUndefined();
    expect(parseDollarsToCents("1e5")).toBe("invalid");
    expect(parseDollarsToCents("-3")).toBe("invalid");
  });

  it("needs a rating, title and 20+ character review, and a reason to reject", () => {
    expect(reviewSubmissionSchema.safeParse({ store: "s", rating: "0", title: "Fine", body: "x".repeat(25) }).success).toBe(false);
    expect(reviewSubmissionSchema.safeParse({ store: "s", rating: "5", title: "Fine", body: "too short" }).success).toBe(false);
    expect(reviewSubmissionSchema.safeParse({ store: "s", rating: "4", title: "Fine", body: "x".repeat(25) }).success).toBe(true);
    expect(moderationDecisionSchema.safeParse({ decision: "reject", reason: "no" }).success).toBe(false);
    expect(moderationDecisionSchema.safeParse({ decision: "reject", reason: "The code did not work at checkout." }).success).toBe(true);
    expect(moderationDecisionSchema.safeParse({ decision: "publish" }).success).toBe(false);
  });
});

describe("roles, privacy and request guards", () => {
  it("ranks roles and treats unknown values as a plain member", () => {
    expect(hasRole("admin", "moderator")).toBe(true);
    expect(hasRole("moderator", "admin")).toBe(false);
    expect(hasRole("superuser", "moderator")).toBe(false);
    expect(hasRole(undefined, "user")).toBe(true);
    // Phase 8 (D-074) added editor and super_admin; anything else is still not a role.
    expect(isRole("editor")).toBe(true);
    expect(isRole("owner")).toBe(false);
  });

  it("stores a coarse device label instead of the User-Agent", () => {
    expect(summarizeUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0")).toBe("Edge on Windows");
    expect(summarizeUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1")).toBe("Safari on iOS");
    expect(summarizeUserAgent(null)).toBe("Unknown device");
    expect(summarizeUserAgent("x".repeat(5000)).length).toBeLessThanOrEqual(40);
  });

  it("redacts emails, tokens and link queries from log lines", () => {
    const line = redactForLog("Sign-up attempt for existing email: jane@example.com token abcdefghijklmnopqrstuvwxyz123456 https://x.test/reset?token=abc#t=1");
    expect(line).not.toMatch(/jane@example\.com|abcdefghijklmnopqrstuvwxyz123456|token=abc/);
  });

  it("accepts only same-origin state-changing requests", () => {
    const h = (origin?: string) => new Headers(origin ? { origin } : {});
    expect(isAllowedOrigin(h("http://127.0.0.1:3002"), "http://127.0.0.1:3002")).toBe(true);
    expect(isAllowedOrigin(h("https://evil.example"), "http://127.0.0.1:3002")).toBe(false);
    expect(isAllowedOrigin(h("null"), "http://127.0.0.1:3002")).toBe(false);
    expect(isAllowedOrigin(h(), "http://127.0.0.1:3002")).toBe(false);
  });

  it("keys rate limits by HMAC: no email address or IP is stored", () => {
    process.env.HASH_SECRET ??= "unit-test-only-hash-secret-0123456789abcdef";
    const rules = limitRules("sign-in", { email: "Jane@Example.com", ip: "203.0.113.9", day: "2026-12-16" });
    expect(rules).toHaveLength(2);
    for (const r of rules) {
      expect(r.key).not.toMatch(/jane|example|203\.0\.113/i);
      expect(r.key).toMatch(/^[a-z0-9_-]{1,32}:[A-Za-z0-9_:-]{1,120}$/);
    }
    expect(limitRules("sign-in", { email: "jane@example.com", day: "d" })[0].key).toBe(limitRules("sign-in", { email: " JANE@example.com ", day: "d" })[0].key);
    // Without a trusted proxy there is no IP rule at all.
    expect(limitRules("reset-password", { day: "d" })).toEqual([]);
  });

  it("the signed-in hint cookie carries no identity", () => {
    expect(hasSignedInHint("a=b; wac_signed_in=1")).toBe(true);
    expect(hasSignedInHint("wac_signed_in=abc")).toBe(false);
  });
});

describe("environment safety", () => {
  it("refuses to start when an environment variable would turn telemetry on", () => {
    expect(() => assertAuthTelemetryDisabled({ BETTER_AUTH_TELEMETRY: "1" } as unknown as NodeJS.ProcessEnv)).toThrow(EnvError);
    expect(() => assertAuthTelemetryDisabled({ BETTER_AUTH_TELEMETRY_ENDPOINT: "https://x" } as unknown as NodeJS.ProcessEnv)).toThrow(EnvError);
    expect(() => assertAuthTelemetryDisabled({ BETTER_AUTH_TELEMETRY: "0" } as unknown as NodeJS.ProcessEnv)).not.toThrow();
    expect(() => assertAuthTelemetryDisabled({} as unknown as NodeJS.ProcessEnv)).not.toThrow();
  });

  it("never allows the development outbox in production and requires full SMTP settings", () => {
    expect(getEmailEnv({} as unknown as NodeJS.ProcessEnv)).toEqual({ transport: "disabled" });
    expect(() => getEmailEnv({ EMAIL_TRANSPORT: "outbox", NODE_ENV: "production" } as unknown as NodeJS.ProcessEnv)).toThrow(/not allowed in production/);
    expect(() => getEmailEnv({ EMAIL_TRANSPORT: "smtp", NODE_ENV: "production" } as unknown as NodeJS.ProcessEnv)).toThrow(/SMTP_HOST/);
    const smtp = getEmailEnv({ EMAIL_TRANSPORT: "smtp", EMAIL_FROM: "WorthACent <no-reply@worthacent.com>", SMTP_HOST: "smtp.example.com", SMTP_PORT: "587", SMTP_SECURE: "false", SMTP_USER: "u", SMTP_PASSWORD: "p" } as unknown as NodeJS.ProcessEnv);
    expect(smtp).toMatchObject({ transport: "smtp", port: 587, secure: false });
    expect(() => getEmailEnv({ EMAIL_TRANSPORT: "sendgrid" } as unknown as NodeJS.ProcessEnv)).toThrow(/EMAIL_TRANSPORT/);
  });

  it("puts one-time tokens in the URL fragment, never the query string", () => {
    const url = tokenLink("https://worthacent.com", "/reset-password/", "tok_123");
    expect(url).toBe("https://worthacent.com/reset-password/#token=tok_123");
    expect(new URL(url).search).toBe("");
    const mail = resetPasswordEmail("Jane <b>", url);
    expect(mail.html).not.toContain("<b>");
    expect(verificationEmail("Jane", url).text).toContain(url);
  });
});
