import { describe, expect, it } from "vitest";
import { isSafeDestinationUrl } from "@/lib/security/url";
import { clickDedupeKey, couponVoterKey, hmacIdentifier } from "@/lib/security/hashing";
import { redactSecrets, safeErrorMessage } from "@/lib/errors";
import { VOTER_KEY_PATTERN } from "@/features/verification/model";

const SECRET = "unit-test-secret-0123456789abcdef0123456789";

describe("destination URL safety", () => {
  it("accepts public https URLs", () => {
    expect(isSafeDestinationUrl("https://www.nike.com/")).toBe(true);
    expect(isSafeDestinationUrl("https://example.com/path?x=1#y")).toBe(true);
  });
  it.each([
    "http://nike.com",
    "javascript:alert(1)",
    "data:text/html,hi",
    "https://user:pass@nike.com",
    "https://localhost/",
    "https://127.0.0.1/",
    "https://[::1]/",
    "https://intranet/",
    "https://printer.local/",
    "//nike.com",
    "not a url",
    `https://nike.com/${"a".repeat(2100)}`,
  ])("rejects %s", (url) => {
    expect(isSafeDestinationUrl(url)).toBe(false);
  });
});

describe("anonymous identifier hashing", () => {
  it("is deterministic per purpose and secret, and never contains the input", () => {
    const a = hmacIdentifier("p", "session-123", SECRET);
    expect(a).toBe(hmacIdentifier("p", "session-123", SECRET));
    expect(a).not.toBe(hmacIdentifier("other", "session-123", SECRET));
    expect(a).not.toBe(hmacIdentifier("p", "session-123", SECRET + "x"));
    expect(a).not.toContain("session-123");
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
  it("builds voter keys that satisfy the stored pattern", () => {
    expect(couponVoterKey({ userId: "665f1c2b9a1e4b0012345678" })).toMatch(VOTER_KEY_PATTERN);
    expect(couponVoterKey({ anonymousSessionId: "abc" }, SECRET)).toMatch(VOTER_KEY_PATTERN);
  });
  it("rotates click dedupe keys daily", () => {
    const d1 = clickDedupeKey("s", new Date("2026-12-12T23:59:59Z"), SECRET);
    const d1b = clickDedupeKey("s", new Date("2026-12-12T00:00:00Z"), SECRET);
    const d2 = clickDedupeKey("s", new Date("2026-12-13T00:00:00Z"), SECRET);
    expect(d1).toBe(d1b);
    expect(d1).not.toBe(d2);
  });
});

describe("secret redaction", () => {
  it("removes credentials embedded in connection strings", () => {
    const msg = "MongoServerError: auth failed for mongodb+srv://alice:s3cr3t@cluster0.example.net/db";
    const out = redactSecrets(msg);
    expect(out).not.toContain("alice");
    expect(out).not.toContain("s3cr3t");
    expect(out).toContain("mongodb+srv://[REDACTED]@cluster0.example.net");
  });
  it("removes explicitly provided secret values", () => {
    expect(safeErrorMessage(new Error("bad token XYZSECRET1"), ["XYZSECRET1"])).toBe("Error: bad token [REDACTED]");
  });
});
