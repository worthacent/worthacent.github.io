/**
 * Phase 8A (D-074, D-077): server-side enforcement for all five roles.
 * The REAL page guard (requireAdmin), action guard (adminGuard) and Server
 * Actions are called directly, exactly as a hand-crafted HTTP request would
 * reach them (a Server Action is a public POST endpoint), so nothing here
 * depends on what the browser shows. `next/headers` is replaced by a request
 * double carrying the Origin and the real session cookie of each TEST FIXTURE
 * account; Better Auth and MongoDB (worthacent_test) run for real.
 */
import { ObjectId, type Db } from "mongodb";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const req = vi.hoisted(() => ({ headers: new Headers(), jar: new Map<string, string>() }));

vi.mock("next/headers", () => ({
  headers: async () => req.headers,
  cookies: async () => ({
    get: (name: string) => (req.jar.has(name) ? { name, value: req.jar.get(name)! } : undefined),
    getAll: () => [...req.jar].map(([name, value]) => ({ name, value })),
    has: (name: string) => req.jar.has(name),
    set: (name: string | { name: string; value: string }, value?: string) => {
      if (typeof name === "string") req.jar.set(name, value ?? "");
      else req.jar.set(name.name, name.value);
    },
    delete: (name: string) => req.jar.delete(name),
    toString: () => [...req.jar].map(([k, v]) => `${k}=${v}`).join("; "),
  }),
}));
vi.mock("next/cache", async (orig) => ({ ...(await orig<object>()), updateTag: vi.fn(), revalidateTag: vi.fn() }));

import { col } from "@/lib/db/collections";
import { getAuth, resetAuthForTests } from "@/lib/auth/auth";
import { can, PERMISSIONS, requiresTwoFactor } from "@/lib/auth/permissions";
import { resetReadinessForTests } from "@/lib/auth/readiness";
import { isStaff, ROLES, type Role } from "@/lib/auth/roles";
import { requireAdmin } from "@/lib/auth/viewer";
import { clearOutbox, listOutbox } from "@/lib/email/outbox";
import { resetAccountEnvCacheForTests } from "@/lib/env";
import { adminGuard } from "@/features/admin/guard";
import { moderateAction } from "@/features/community/actions";
import { disableTwoFactorAction, regenerateRecoveryCodesAction, startTwoFactorSetupAction } from "@/features/security/actions";
import { setupKeyFromUri } from "@/features/security/totp";
import { createStore } from "@/features/stores/repository";
import { createOfferSubmission } from "@/features/submissions/repository";
import { couponSubmissionSchema, offerDedupeKey } from "@/features/submissions/schemas";
import { totp } from "../support/totp";
import { freshTestDb, teardown } from "./helpers";

let db: Db;
const PASSWORD = "correct horse battery staple";
const ORIGIN = "http://127.0.0.1:3999";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0";

type Account = { label: string; email: string; role: Role; twoFactor: boolean; cookie: string; id: ObjectId };
const accounts: Account[] = [];

function cookiesFrom(res: { headers: Headers }): string {
  return res.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .filter((c) => !/=$/.test(c))
    .join("; ");
}

/** Makes the next guard call look like a request from this account (or a guest). */
function as(account: Account | null, origin: string | null = ORIGIN): void {
  req.headers = new Headers({ "user-agent": UA, ...(origin ? { origin } : {}), ...(account ? { cookie: account.cookie } : {}) });
  req.jar = new Map(
    (account?.cookie ?? "")
      .split("; ")
      .filter(Boolean)
      .map((c) => [c.slice(0, c.indexOf("=")), c.slice(c.indexOf("=") + 1)] as [string, string]),
  );
}

function fd(values: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) f.set(k, v);
  return f;
}

/** Next.js redirect()/notFound() throw errors with a digest; returns which one. */
async function outcome(p: Promise<unknown>): Promise<string> {
  try {
    await p;
    return "allowed";
  } catch (err) {
    const digest = String((err as { digest?: unknown }).digest ?? "");
    if (digest.startsWith("NEXT_REDIRECT")) return `redirect:${digest.split(";")[2]}`;
    if (digest.startsWith("NEXT_HTTP_ERROR_FALLBACK;404")) return "not-found";
    throw err;
  }
}

async function makeAccount(label: string, role: Role, twoFactor: boolean): Promise<Account> {
  const email = `guard-${label}@test.example`;
  const auth = await getAuth();
  clearOutbox();
  await auth.api.signUpEmail({ body: { name: `Guard ${label}`, email, password: PASSWORD }, headers: new Headers({ origin: ORIGIN, "user-agent": UA }) });
  const link = listOutbox().find((m) => m.to === email && m.kind === "verify-email")!.actionUrl!;
  await auth.api.verifyEmail({ query: { token: new URLSearchParams(new URL(link).hash.slice(1)).get("token")! }, headers: new Headers({ origin: ORIGIN }) });
  const user = await col(db, "users").findOneAndUpdate({ email }, { $set: { role } }, { returnDocument: "after" });
  const signIn = async () => {
    const res = await auth.api.signInEmail({ body: { email, password: PASSWORD }, headers: new Headers({ origin: ORIGIN, "user-agent": UA }), returnHeaders: true });
    return { body: res.response as Record<string, unknown>, cookie: cookiesFrom(res) };
  };
  let { cookie } = await signIn();
  if (twoFactor) {
    const headers = new Headers({ origin: ORIGIN, "user-agent": UA, cookie });
    const started = await auth.api.enableTwoFactor({ body: { password: PASSWORD }, headers });
    const key = setupKeyFromUri("totpURI" in started ? started.totpURI : "")!;
    vi.setSystemTime(Date.now() + 30_000);
    const res = await auth.api.verifyTOTP({ body: { code: totp(key) }, headers, returnHeaders: true });
    cookie = cookiesFrom(res);
  }
  return { label, email, role, twoFactor, cookie, id: user!._id };
}

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date() });
  resetAccountEnvCacheForTests();
  resetAuthForTests();
  resetReadinessForTests();
  db = await freshTestDb();
  accounts.push(
    await makeAccount("member", "user", false),
    await makeAccount("moderator", "moderator", false),
    await makeAccount("moderator-2fa", "moderator", true),
    await makeAccount("editor", "editor", false),
    await makeAccount("admin-no2fa", "admin", false),
    await makeAccount("admin", "admin", true),
    await makeAccount("super-no2fa", "super_admin", false),
    await makeAccount("super", "super_admin", true),
  );
}, 240_000);

afterAll(async () => {
  vi.useRealTimers();
  await teardown(db);
});

describe("every role on the server (permission table × 2FA requirement)", () => {
  it("covers all five roles", () => {
    expect(new Set(accounts.map((a) => a.role))).toEqual(new Set(ROLES));
  });

  it("adminGuard allows exactly the table's permissions, and nothing but Security before required 2FA", async () => {
    for (const a of accounts) {
      for (const permission of PERMISSIONS) {
        as(a);
        const result = await adminGuard(permission);
        const blockedBy2fa = requiresTwoFactor(a.role) && !a.twoFactor && permission !== "security.self";
        const expected = can(a.role, permission) && !blockedBy2fa;
        expect({ account: a.label, permission, allowed: result.ok }).toEqual({ account: a.label, permission, allowed: expected });
      }
    }
    // 8 accounts × 19 permissions = 152 sequential guard calls against the
    // remote test database (session read + rate-limit write each): ~25 s.
  }, 120_000);

  it("requireAdmin: guests and members get not-found; administrators without 2FA are sent to Security; the rest get exactly their pages", async () => {
    const pages = ["dashboard.view", "moderation.manage", "security.self", "catalog.manage", "roles.assign_admin"] as const;
    as(null);
    for (const p of pages) expect(await outcome(requireAdmin(p))).toBe("not-found");
    for (const a of accounts) {
      for (const p of pages) {
        as(a);
        const got = await outcome(requireAdmin(p));
        const expected = !isStaff(a.role)
          ? "not-found"
          : p !== "security.self" && requiresTwoFactor(a.role) && !a.twoFactor
            ? "redirect:/admin/security/"
            : can(a.role, p)
              ? "allowed"
              : "not-found";
        expect({ account: a.label, page: p, got }).toEqual({ account: a.label, page: p, got: expected });
      }
    }
  });

  it("refuses requests without a matching Origin, even with a valid administrator session", async () => {
    const admin = accounts.find((a) => a.label === "super")!;
    for (const origin of [null, "https://attacker.example", "null"]) {
      as(admin, origin);
      expect((await adminGuard("dashboard.view")).ok).toBe(false);
    }
  });
});

describe("direct Server Action calls (what a crafted POST reaches)", () => {
  let submissionId: string;

  beforeAll(async () => {
    const store = await createStore(db, { name: "TEST FIXTURE Guard Store", slug: "test-fixture-guard", websiteUrl: "https://www.guard-store.example/", status: "published", categoryIds: [] });
    const member = accounts.find((a) => a.label === "member")!;
    const data = couponSubmissionSchema().parse({ store: "test-fixture-guard", offerUrl: "https://www.guard-store.example/x", code: "GUARDTEST", discountType: "percent", title: "TEST FIXTURE guard coupon", expiresAt: "", description: "", minSpend: "", restrictions: "", products: "", evidence: "" });
    const r = await createOfferSubmission(db, { type: "coupon", submitterId: member.id, storeId: store._id, dedupeKey: offerDedupeKey("coupon", store._id.toHexString(), { code: data.code, url: data.offerUrl }), data });
    if (!r.ok) throw new Error("fixture submission failed");
    submissionId = (await col(db, "submissions").findOne({ status: "pending" }))!._id.toHexString();
  });

  const approve = () => fd({ kind: "coupon", id: submissionId, decision: "approve" });
  const pending = async () => (await col(db, "submissions").findOne({ _id: new ObjectId(submissionId) }))!.status === "pending";

  it("moderation is refused for guests, members, and administrators who have not finished 2FA; nothing changes", async () => {
    as(null);
    expect((await moderateAction({ status: "idle" }, approve())).status).toBe("error");
    for (const label of ["member", "admin-no2fa", "super-no2fa"]) {
      as(accounts.find((a) => a.label === label)!);
      expect(await moderateAction({ status: "idle" }, approve())).toEqual({ status: "error", message: "You do not have permission to do that." });
    }
    // A forged Origin is refused even for a fully enrolled administrator.
    as(accounts.find((a) => a.label === "admin")!, "https://attacker.example");
    expect((await moderateAction({ status: "idle" }, approve())).status).toBe("error");
    expect(await pending()).toBe(true);
    expect(await col(db, "coupons").countDocuments({ title: "TEST FIXTURE guard coupon" })).toBe(0);
  });

  it("the same request from an administrator with 2FA succeeds (control)", async () => {
    as(accounts.find((a) => a.label === "admin")!);
    expect(await moderateAction({ status: "idle" }, approve())).toMatchObject({ status: "success" });
    expect(await pending()).toBe(false);
  });

  it("security actions: members are refused; administrators without 2FA may only set it up; required 2FA cannot be turned off", async () => {
    as(accounts.find((a) => a.label === "member")!);
    expect(await startTwoFactorSetupAction({ status: "idle" }, fd({ password: PASSWORD }))).toEqual({ status: "error", message: "You do not have permission to do that." });

    as(accounts.find((a) => a.label === "admin-no2fa")!);
    expect(await regenerateRecoveryCodesAction({ status: "idle" }, fd({ password: PASSWORD }))).toEqual({ status: "error", message: "Turn on two-factor authentication first." });
    const started = await startTwoFactorSetupAction({ status: "idle" }, fd({ password: PASSWORD }));
    expect(started.status).toBe("success");
    // The plugin writes an unverified record only: the account is not enabled by starting setup.
    expect((await col(db, "users").findOne({ email: "guard-admin-no2fa@test.example" }))?.twoFactorEnabled).not.toBe(true);

    for (const label of ["admin", "super"]) {
      as(accounts.find((a) => a.label === label)!);
      expect(await disableTwoFactorAction({ status: "idle" }, fd({ password: PASSWORD }))).toMatchObject({ status: "error", message: expect.stringContaining("must keep two-factor") });
      expect((await col(db, "users").findOne({ email: `guard-${label}@test.example` }))?.twoFactorEnabled).toBe(true);
    }
  });
});
