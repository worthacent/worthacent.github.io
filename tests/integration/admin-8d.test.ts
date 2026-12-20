/**
 * Phase 8D (D-080): homepage settings, verification records, catalog exports
 * and the browser import. The real Server Actions and routes run against the
 * isolated worthacent_test database with real Better Auth sessions. Every
 * record and image here is a TEST FIXTURE created by this file.
 */
import { ObjectId, type Db } from "mongodb";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const req = vi.hoisted(() => ({ headers: new Headers(), jar: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  headers: async () => req.headers,
  cookies: async () => ({
    get: (name: string) => (req.jar.has(name) ? { name, value: req.jar.get(name)! } : undefined),
    getAll: () => [...req.jar].map(([name, value]) => ({ name, value })),
    has: (name: string) => req.jar.has(name),
    set: () => undefined,
    delete: (name: string) => req.jar.delete(name),
    toString: () => [...req.jar].map(([k, v]) => `${k}=${v}`).join("; "),
  }),
}));
const tags = vi.hoisted(() => ({ updated: [] as string[] }));
vi.mock("next/cache", async (orig) => ({ ...(await orig<object>()), updateTag: (t: string) => tags.updated.push(t), revalidateTag: vi.fn() }));

import { col } from "@/lib/db/collections";
import { getAuth, resetAuthForTests } from "@/lib/auth/auth";
import { resetReadinessForTests } from "@/lib/auth/readiness";
import type { Role } from "@/lib/auth/roles";
import { clearOutbox, listOutbox } from "@/lib/email/outbox";
import { resetAccountEnvCacheForTests } from "@/lib/env";
import { dateToLocalInput } from "@/lib/time/zoned";
import { ADMIN_DENIED } from "@/features/admin/guard";
import { saveHomepageAction } from "@/features/admin/homepage/actions";
import { homepageFormValues } from "@/features/admin/homepage/form";
import { recordVerificationAction, saveVerificationRulesAction } from "@/features/admin/verifications/actions";
import { verificationQueue } from "@/features/admin/verifications/queries";
import { importAction } from "@/features/admin/import/actions";
import type { ImportState } from "@/features/admin/import/report";
import { csvCell } from "@/features/admin/export/csv";
import { deleteMediaAction, setMediaStatusAction, uploadMediaAction } from "@/features/admin/media/actions";
import { mediaUsage } from "@/features/media/repository";
import { DEFAULT_HOMEPAGE_SETTINGS, getHomepageSettings, getHomepageSettingsDoc } from "@/features/home/settings";
import { loadHomeData } from "@/features/home/queries";
import { selectHomeView } from "@/features/home/view";
import { getVerificationRules, getVerificationRulesDoc } from "@/features/settings/repository";
import { createStore } from "@/features/stores/repository";
import { createCoupon, type NewCoupon } from "@/features/coupons/repository";
import { DEFAULT_VERIFICATION_RULES } from "@/features/verification/model";
import { GET as exportRoute } from "@/app/(site)/admin/export/[file]/route";
import { freshTestDb, teardown } from "./helpers";

let db: Db;
const PASSWORD = "correct horse battery staple";
const ORIGIN = "http://127.0.0.1:3999";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 Edg/140.0";

type Account = { email: string; cookie: string; id: ObjectId };
type Label = "member" | "moderator" | "editor" | "admin";
const acc = {} as Record<Label, Account>;

function cookiesFrom(res: { headers: Headers }): string {
  return res.headers.getSetCookie().map((c) => c.split(";")[0]).filter((c) => !/=$/.test(c)).join("; ");
}

function as(account: Account | null, origin: string | null = ORIGIN): void {
  req.headers = new Headers({ "user-agent": UA, ...(origin ? { origin } : {}), ...(account ? { cookie: account.cookie } : {}) });
  req.jar = new Map((account?.cookie ?? "").split("; ").filter(Boolean).map((c) => [c.slice(0, c.indexOf("=")), c.slice(c.indexOf("=") + 1)] as [string, string]));
}

type FormInput = Record<string, string | string[] | File>;
function form(values: FormInput): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) {
    if (v instanceof File) f.append(k, v);
    else for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  }
  return f;
}

type Result = { redirect?: string; state?: ImportState };
async function run(action: (p: never, f: FormData) => Promise<unknown>, values: FormInput): Promise<Result> {
  try {
    return { state: (await action({ status: "idle" } as never, form(values))) as never };
  } catch (err) {
    const digest = String((err as { digest?: unknown }).digest ?? "");
    if (digest.startsWith("NEXT_REDIRECT")) return { redirect: digest.split(";")[2] };
    throw err;
  }
}

async function makeAccount(label: Label, role: Role, twoFactor = false): Promise<Account> {
  const email = `p8d2-${label}@test.example`;
  const auth = await getAuth();
  clearOutbox();
  await auth.api.signUpEmail({ body: { name: `P8D ${label}`, email, password: PASSWORD }, headers: new Headers({ origin: ORIGIN, "user-agent": UA }) });
  const link = listOutbox().find((m) => m.to === email && m.kind === "verify-email")!.actionUrl!;
  await auth.api.verifyEmail({ query: { token: new URLSearchParams(new URL(link).hash.slice(1)).get("token")! }, headers: new Headers({ origin: ORIGIN }) });
  const user = await col(db, "users").findOneAndUpdate({ email }, { $set: { role } }, { returnDocument: "after" });
  const res = await auth.api.signInEmail({ body: { email, password: PASSWORD }, headers: new Headers({ origin: ORIGIN, "user-agent": UA }), returnHeaders: true });
  if (twoFactor) await col(db, "users").updateOne({ email }, { $set: { twoFactorEnabled: true } });
  return { email, cookie: cookiesFrom(res), id: user!._id };
}

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
let shop: Awaited<ReturnType<typeof createStore>>;
let live: Awaited<ReturnType<typeof createCoupon>>;
let draft: Awaited<ReturnType<typeof createCoupon>>;

const coupon = (extra: Partial<NewCoupon> = {}): NewCoupon => ({
  storeId: shop._id,
  offerType: "percent",
  title: "TEST FIXTURE 20% off",
  discount: { unit: "percent", value: 20 },
  appliesTo: "storewide",
  stacking: "unknown",
  status: "published",
  source: "admin",
  ...extra,
});

beforeAll(async () => {
  resetAccountEnvCacheForTests();
  resetAuthForTests();
  resetReadinessForTests();
  db = await freshTestDb();
  acc.member = await makeAccount("member", "user");
  acc.moderator = await makeAccount("moderator", "moderator");
  acc.editor = await makeAccount("editor", "editor");
  acc.admin = await makeAccount("admin", "admin", true);
  shop = await createStore(db, { name: "TEST FIXTURE Settings Shop", slug: "test-fixture-settings-shop", websiteUrl: "https://www.settings-fixture.example/", status: "published", categoryIds: [] });
  live = await createCoupon(db, coupon({ code: "TESTFIXLIVE" }), new Date(Date.now() - 2 * DAY));
  draft = await createCoupon(db, coupon({ title: "TEST FIXTURE draft", code: "TESTFIXDRAFT", status: "draft" }));
}, 240_000);

afterAll(async () => {
  await teardown(db);
});

beforeEach(() => {
  tags.updated = [];
});

/* ------------------------------- homepage -------------------------------- */

async function homepageForm(overrides: Record<string, string | string[]> = {}): Promise<FormInput> {
  const doc = await getHomepageSettingsDoc(db);
  const banner = doc.settings.banner ? await col(db, "media").findOne({ _id: doc.settings.banner.mediaId }) : null;
  return { ...homepageFormValues(doc.settings, doc.updatedAt, banner?.publicId ?? null), ...overrides };
}

describe("homepage settings", () => {
  it("is for editors and up: members and moderators are refused, nothing is written", async () => {
    for (const who of [acc.member, acc.moderator]) {
      as(who);
      expect((await run(saveHomepageAction, await homepageForm())).state).toEqual(ADMIN_DENIED);
    }
    as(acc.editor, "https://attacker.example");
    expect((await run(saveHomepageAction, await homepageForm())).state?.status).toBe("error");
    expect(await col(db, "settings").countDocuments({ _id: "homepage" })).toBe(0);
  });

  it("validates every value and refuses unknown or unpublished pinned coupons", async () => {
    as(acc.editor);
    const bad = await run(saveHomepageAction, await homepageForm({ threshold_popularStores: "0", limit_heroChips: "99", weight_value: "2", group_2: "percent", activity_window_days: "abc" }));
    expect(Object.keys(bad.state?.fieldErrors ?? {}).sort()).toEqual(["activity_window_days", "group_1", "limit_heroChips", "threshold_popularStores", "weight_value"]);
    const pinned = await run(saveHomepageAction, await homepageForm({ pinned_offers: `${live.offerId}\n${draft.offerId}` }));
    expect(pinned.state?.fieldErrors?.pinned_offers).toContain(draft.offerId);
    const tooMany = await run(saveHomepageAction, await homepageForm({ pinned_offers: "aaaaaaaaaaaa bbbbbbbbbbbb cccccccccccc dddddddddddd" }));
    expect(tooMany.state?.fieldErrors?.pinned_offers).toMatch(/at most 3/);
    expect(await col(db, "settings").countDocuments({ _id: "homepage" })).toBe(0);
  });

  it("saves, audits, refreshes the homepage cache, and refuses a stale form", async () => {
    as(acc.editor);
    const stale = await homepageForm();
    const r = await run(saveHomepageAction, await homepageForm({ pinned_offers: live.offerId, hidden_sections: ["reviews", "azDirectory"], threshold_popularStores: "2" }));
    expect(r.redirect).toBe("/admin/homepage/?saved=updated");
    expect(tags.updated).toContain("home");
    const saved = await getHomepageSettings(db);
    expect(saved.ranking.pinnedOfferIds).toEqual([live.offerId]);
    expect(saved.hiddenSections).toEqual(["reviews", "azDirectory"]);
    expect(saved.thresholds.popularStores).toBe(2);
    const audit = await col(db, "audit_logs").findOne({ action: "homepage.update" });
    expect(audit).toMatchObject({ entity: "settings", entityId: "homepage", actorId: acc.editor.id });
    expect(Object.keys(audit!.after ?? {}).sort()).toEqual(["hiddenSections", "ranking", "thresholds"]);
    // The form loaded before this save is refused instead of overwriting it.
    const conflict = await run(saveHomepageAction, { ...stale, threshold_popularStores: "9" });
    expect(conflict.state?.message).toMatch(/Someone else changed this record/);
    expect((await getHomepageSettings(db)).thresholds.popularStores).toBe(2);
  });

  it("hides chosen sections on the homepage without ever adding one", async () => {
    const data = await loadHomeData(db);
    expect(data.hiddenSections).toEqual(["reviews", "azDirectory"]);
    const view = selectHomeView({ ...data, reviews: Array.from({ length: 5 }, () => data.reviews[0]!).filter(Boolean) }, { now: new Date(), howWeVerifyApproved: true, azDirectoryAvailable: true });
    expect(view.reviews).toBeNull();
    expect(view.azDirectory).toBe(false);
    expect(view.howWeVerify).not.toBeNull();
    // Nothing hidden and no data: still nothing invented.
    const empty = selectHomeView({ ...data, hiddenSections: [], popularStores: [] }, { now: new Date(), howWeVerifyApproved: false, azDirectoryAvailable: false });
    expect(empty.popularStores).toBeNull();
  });

  it("accepts only internal banner links and a banner-kind image", async () => {
    as(acc.editor);
    for (const href of ["https://other.example/", "//other.example/", "/deals?x=1", "/Deals/", "javascript:alert(1)"]) {
      const r = await run(saveHomepageAction, await homepageForm({ banner_media: "aaaaaaaaaaaa", banner_alt: "TEST FIXTURE banner", banner_href: href }));
      expect(r.state?.fieldErrors?.banner_href, href).toMatch(/page of this site/);
    }
    const noImage = await run(saveHomepageAction, await homepageForm({ banner_active: "true" }));
    expect(noImage.state?.fieldErrors?.banner_media).toMatch(/Choose a banner image/);
  });

  it("shows a banner only when switched on, in its dates and published; its image cannot be deleted while used", async () => {
    as(acc.editor);
    const png = await sharp({ create: { width: 1200, height: 300, channels: 3, background: { r: 20, g: 90, b: 160 } } }).png().toBuffer();
    const up = await run(uploadMediaAction, {
      kind: "banner",
      title: "TEST FIXTURE banner",
      alt: "TEST FIXTURE blue banner",
      rights_basis: "own_work",
      rights_note: "",
      rights_confirm: "yes",
      file: new File([new Uint8Array(png)], "banner.png", { type: "image/png" }),
    });
    const bannerId = up.redirect!.split("/")[3]!;
    // A logo-kind image is refused as a banner.
    const logoPng = await sharp({ create: { width: 200, height: 200, channels: 3, background: { r: 200, g: 10, b: 10 } } }).png().toBuffer();
    const logoUp = await run(uploadMediaAction, { kind: "logo", title: "TEST FIXTURE logo", alt: "TEST FIXTURE red", rights_basis: "own_work", rights_note: "", rights_confirm: "yes", file: new File([new Uint8Array(logoPng)], "l.png", { type: "image/png" }) });
    const logoId = logoUp.redirect!.split("/")[3]!;
    expect((await run(saveHomepageAction, await homepageForm({ banner_media: logoId, banner_alt: "TEST FIXTURE", banner_active: "true" }))).state?.fieldErrors?.banner_media).toMatch(/different purpose/);

    const saved = await run(saveHomepageAction, await homepageForm({ banner_media: bannerId, banner_alt: "TEST FIXTURE winter sale banner", banner_href: "/deals/", banner_active: "true" }));
    expect(saved.redirect).toMatch(/saved=updated/);
    // Draft image: no banner.
    expect((await loadHomeData(db)).banner).toBeNull();
    const media = (await col(db, "media").findOne({ publicId: bannerId }))!;
    await run(setMediaStatusAction, { id: bannerId, updated_at: media.updatedAt.toISOString(), decision: "publish" });
    const data = await loadHomeData(db);
    expect(data.banner).toMatchObject({ src: `/media/${bannerId}/full.webp`, alt: "TEST FIXTURE winter sale banner", href: "/deals/", width: 1200, height: 300 });
    expect(selectHomeView(data, { now: new Date(), howWeVerifyApproved: false, azDirectoryAvailable: false }).banner).toMatchObject({ href: "/deals/" });
    // Outside its dates: hidden at request time.
    expect(selectHomeView({ ...data, banner: { ...data.banner!, startsAt: new Date(Date.now() + DAY).toISOString() } }, { now: new Date(), howWeVerifyApproved: false, azDirectoryAvailable: false }).banner).toBeNull();
    // Used by the homepage: listed, and deletion is refused.
    expect((await mediaUsage(db, media._id)).map((u) => u.where)).toEqual(["homepage"]);
    as(acc.admin);
    const fresh = (await col(db, "media").findOne({ publicId: bannerId }))!;
    expect((await run(deleteMediaAction, { id: bannerId, updated_at: fresh.updatedAt.toISOString(), password: PASSWORD })).state?.message).toMatch(/cannot be deleted/);
    // Switched off: no banner.
    as(acc.editor);
    await run(saveHomepageAction, await homepageForm({ banner_active: "" }));
    expect((await loadHomeData(db)).banner).toBeNull();
    expect((await getHomepageSettings(db)).banner?.mediaId).toEqual(media._id);
  });

  it("falls back to the approved defaults when the stored document is invalid", async () => {
    const before = await col(db, "settings").findOne({ _id: "homepage" });
    await col(db, "settings").updateOne({ _id: "homepage" }, { $set: { "value.thresholds.popularStores": "lots" } });
    const doc = await getHomepageSettingsDoc(db);
    expect(doc.valid).toBe(false);
    expect(doc.settings).toEqual(DEFAULT_HOMEPAGE_SETTINGS);
    await col(db, "settings").replaceOne({ _id: "homepage" }, before!);
  });
});

/* ----------------------------- verifications ------------------------------ */

const record = (extra: Record<string, string> = {}) => ({
  offer_id: live.offerId,
  method: "admin",
  result: "success",
  verified_at: dateToLocalInput(new Date(Date.now() - HOUR)),
  note: "TEST FIXTURE: code applied 20% at checkout before payment.",
  confirm: "yes",
  ...extra,
});

describe("verification records", () => {
  it("are for moderators and up; members, guests and forged Origins are refused", async () => {
    for (const who of [null, acc.member]) {
      as(who);
      expect((await run(recordVerificationAction, record())).state?.status).toBe("error");
    }
    as(acc.moderator, "https://attacker.example");
    expect((await run(recordVerificationAction, record())).state?.status).toBe("error");
    expect(await col(db, "coupon_verifications").countDocuments()).toBe(0);
  });

  it("validates the method, result, date, note and the confirmation", async () => {
    as(acc.moderator);
    const r = await run(recordVerificationAction, record({ method: "community_checkout", result: "maybe", note: "short", confirm: "" }));
    expect(Object.keys(r.state?.fieldErrors ?? {}).sort()).toEqual(["confirm", "method", "note", "result"]);
    const future = await run(recordVerificationAction, record({ verified_at: dateToLocalInput(new Date(Date.now() + DAY)) }));
    expect(future.state?.fieldErrors?.verified_at).toMatch(/future/);
    const old = await run(recordVerificationAction, record({ verified_at: dateToLocalInput(new Date(Date.now() - 400 * DAY)) }));
    expect(old.state?.fieldErrors?.verified_at).toMatch(/365 days/);
    expect((await run(recordVerificationAction, record({ offer_id: "zzzzzzzzzzzz" }))).state?.message).toMatch(/not found/);
    expect(await col(db, "coupon_verifications").countDocuments()).toBe(0);
  });

  it("records a real check, updates the coupon's status, audits it and refuses a double submit", async () => {
    as(acc.moderator);
    const values = record();
    const r = await run(recordVerificationAction, values);
    expect(r.redirect).toBe(`/admin/verifications/${live.offerId}/?saved=recorded`);
    expect(tags.updated).toEqual(expect.arrayContaining(["coupons", "stores", "home"]));
    const rec = (await col(db, "coupon_verifications").findOne({ couponId: live._id }))!;
    expect(rec).toMatchObject({ source: "admin", result: "success", evidenceStatus: "none", actorId: acc.moderator.id, details: values.note });
    const after = (await col(db, "coupons").findOne({ _id: live._id }))!;
    expect(after.verification).toMatchObject({ status: "verified", successCount: 1, failureCount: 0 });
    expect(await col(db, "audit_logs").findOne({ action: "verification.record", entityId: live.offerId })).toMatchObject({ entity: "coupon", actorId: acc.moderator.id });
    expect((await run(recordVerificationAction, values)).state?.message).toMatch(/already recorded/);
    expect(await col(db, "coupon_verifications").countDocuments({ couponId: live._id })).toBe(1);
    // A later failed merchant confirmation wins (most recent trusted record).
    await run(recordVerificationAction, record({ method: "merchant", result: "failure", verified_at: dateToLocalInput(new Date(Date.now() - 60_000)), note: "TEST FIXTURE: merchant email says the code ended." }));
    expect((await col(db, "coupons").findOne({ _id: live._id }))!.verification.status).toBe("failed");
  });

  it("the queue lists failed, reported, stale and never-checked live coupons, never drafts", async () => {
    const reported = await createCoupon(db, coupon({ title: "TEST FIXTURE reported", code: "TESTFIXREP" }));
    const now = new Date();
    await col(db, "coupon_votes").insertMany(
      ["a", "b", "c", "d"].map((k, i) => ({ _id: new ObjectId(), couponId: reported._id, voterKey: `u:test-fixture-${k}`, vote: "failed" as const, flagged: i === 3, createdAt: now, updatedAt: now })),
    );
    const q = await verificationQueue(db, DEFAULT_VERIFICATION_RULES, now);
    const byId = new Map(q.rows.map((r) => [r.offerId, r]));
    expect(byId.get(live.offerId)?.reasons).toEqual(["failed"]);
    expect(byId.get(reported.offerId)).toMatchObject({ reasons: ["reported"], failedVotes: 3 });
    expect(byId.has(draft.offerId)).toBe(false);
    expect(q.rows[0]!.offerId).toBe(live.offerId);
  });

  it("rules are for administrators, versioned and audited", async () => {
    as(acc.moderator);
    expect((await run(saveVerificationRulesAction, { stale_after_days: "45", recheck_failed_votes: "3", min_records: "5" })).state).toEqual(ADMIN_DENIED);
    as(acc.editor);
    expect((await run(saveVerificationRulesAction, { stale_after_days: "45", recheck_failed_votes: "3", min_records: "5" })).state).toEqual(ADMIN_DENIED);
    as(acc.admin);
    expect((await run(saveVerificationRulesAction, { stale_after_days: "0", recheck_failed_votes: "x", min_records: "5000" })).state?.fieldErrors).toHaveProperty("stale_after_days");
    // db:init seeds the approved defaults; the form posts the version it loaded.
    const seeded = await getVerificationRulesDoc(db);
    expect(seeded.rules).toEqual(DEFAULT_VERIFICATION_RULES);
    const version = seeded.updatedAt!.toISOString();
    expect((await run(saveVerificationRulesAction, { stale_after_days: "45", recheck_failed_votes: "4", min_records: "5" })).state?.message).toMatch(/Someone else changed/);
    expect((await run(saveVerificationRulesAction, { updated_at: version, stale_after_days: "45", recheck_failed_votes: "4", min_records: "5" })).redirect).toBe("/admin/settings/?saved=settings_saved");
    expect(await getVerificationRules(db)).toEqual({ staleAfterDays: 45, recheckFailedVoteThreshold: 4, minRecordsForSuccessRate: 5 });
    expect(await col(db, "audit_logs").findOne({ action: "settings.update", entityId: "verification_rules" })).toMatchObject({ before: { staleAfterDays: 30, recheckFailedVoteThreshold: 3 }, after: { staleAfterDays: 45, recheckFailedVoteThreshold: 4 } });
    // A second save from the old version is a conflict.
    expect((await run(saveVerificationRulesAction, { updated_at: version, stale_after_days: "30", recheck_failed_votes: "3", min_records: "5" })).state?.message).toMatch(/Someone else changed/);
  });
});

/* -------------------------------- exports --------------------------------- */

async function download(account: Account | null, fileName: string) {
  const headers = new Headers({ "user-agent": UA, ...(account ? { cookie: account.cookie } : {}) });
  return exportRoute(new Request(`http://127.0.0.1:3999/admin/export/${fileName}`, { headers }), { params: Promise.resolve({ file: fileName }) });
}

describe("catalog exports", () => {
  it("are 404 for guests, members and moderators, and for unknown files", async () => {
    for (const who of [null, acc.member, acc.moderator]) expect((await download(who, "stores.csv")).status).toBe(404);
    expect((await download(acc.editor, "users.csv")).status).toBe(404);
    expect((await download(acc.editor, "stores.json")).status).toBe(404);
  });

  it("use the import's columns; codes only for published coupons; audited", async () => {
    const res = await download(acc.editor, "coupons.csv");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="worthacent-coupons-\d{4}-\d{2}-\d{2}\.csv"$/);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    const text = (await res.text()).replace(/^\uFEFF/, "");
    const [header, ...rows] = text.trim().split("\r\n");
    expect(header!.split(",").slice(0, 5)).toEqual(["offer_id", "store_slug", "title", "offer_type", "code"]);
    const liveRow = rows.find((r) => r.startsWith(live.offerId))!;
    const draftRow = rows.find((r) => r.startsWith(draft.offerId))!;
    expect(liveRow).toContain("TESTFIXLIVE");
    expect(draftRow).not.toContain("TESTFIXDRAFT");
    expect(text).not.toMatch(/@test\.example/);
    expect(await col(db, "audit_logs").findOne({ action: "export.download", entityId: "coupons" })).toMatchObject({ actorId: acc.editor.id, after: { rows: rows.length, truncated: false } });
    const stores = await (await download(acc.admin, "stores.csv")).text();
    expect(stores).toContain("test-fixture-settings-shop");
  });

  it("guards spreadsheet formulas and quotes CSV cells", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell("plain")).toBe("plain");
  });
});

/* -------------------------------- imports --------------------------------- */

const CSV = "name,website_url,status\nTEST FIXTURE Imported Shop,https://www.imported-fixture.example/,draft\n";
const csvFile = (text = CSV, name = "stores.csv") => new File([text], name, { type: "text/csv" });

describe("browser import", () => {
  it("a dry run (editors) reports without writing anything", async () => {
    as(acc.moderator);
    expect((await run(importAction, { decision: "dry_run", type: "stores", file: csvFile() })).state).toEqual(ADMIN_DENIED);
    as(acc.editor);
    const before = await col(db, "stores").countDocuments();
    const r = await run(importAction, { decision: "dry_run", type: "stores", file: csvFile() });
    expect(r.state?.status).toBe("success");
    expect(r.state?.report).toMatchObject({ fileName: "stores.csv", ok: true, update: false, errorCount: 0 });
    expect(r.state?.report?.counts.stores).toEqual({ create: 1, update: 0, unchanged: 0, skip: 0 });
    expect(await col(db, "stores").countDocuments()).toBe(before);
    // Errors are reported per line.
    const bad = await run(importAction, { decision: "dry_run", type: "stores", file: csvFile("name,website_url,status\n,http://x.example/,live\n") });
    expect(bad.state?.status).toBe("error");
    expect(bad.state?.report?.ok).toBe(false);
    expect(bad.state?.report?.errors[0]).toMatchObject({ entity: "stores", line: 2 });
    // Refused kinds and unreadable files never reach the plan.
    const reviews = await run(importAction, { decision: "dry_run", file: new File(['{"reviews":[]}'], "x.json", { type: "application/json" }) });
    expect(reviews.state?.fieldErrors?.file).toMatch(/never imported/);
    expect((await run(importAction, { decision: "dry_run", type: "stores", file: new File(["x"], "x.txt") })).state?.fieldErrors?.file).toMatch(/\.csv or \.json/);
  });

  it("commit is for administrators, with the password, the reviewed file and unchanged counts", async () => {
    as(acc.editor);
    const dry = (await run(importAction, { decision: "dry_run", type: "stores", file: csvFile() })).state!.report!;
    const reviewed = { reviewed_hash: dry.hash, reviewed_plan: dry.fingerprint };
    expect((await run(importAction, { decision: "commit", type: "stores", file: csvFile(), password: PASSWORD, ...reviewed })).state).toEqual(ADMIN_DENIED);
    as(acc.admin);
    const wrong = await run(importAction, { decision: "commit", type: "stores", file: csvFile(), password: "wrong password", ...reviewed });
    expect(wrong.state?.fieldErrors?.password).toMatch(/incorrect/);
    // The report stays, so the commit panel and its password error stay on screen.
    expect(wrong.state?.report?.fingerprint).toBe(reviewed.reviewed_plan);
    const other = await run(importAction, { decision: "commit", type: "stores", update: "true", file: csvFile(), password: PASSWORD, ...reviewed });
    expect(other.state?.message).toMatch(/not the file and options you reviewed/);
    expect(await col(db, "stores").countDocuments({ slug: "test-fixture-imported-shop" })).toBe(0);

    const done = await run(importAction, { decision: "commit", type: "stores", file: csvFile(), password: PASSWORD, ...reviewed });
    expect(done.state?.status).toBe("success");
    expect(done.state?.report?.committed).toEqual({ created: 1, updated: 0, skipped: 0 });
    expect(tags.updated).toEqual(expect.arrayContaining(["stores", "home"]));
    const created = (await col(db, "stores").findOne({ slug: "test-fixture-imported-shop" }))!;
    expect(created.status).toBe("draft");
    expect(await col(db, "audit_logs").findOne({ action: "import.create", entityId: created.publicId })).toMatchObject({ actorId: acc.admin.id });
    expect(await col(db, "audit_logs").findOne({ action: "import.commit" })).toMatchObject({ actorId: acc.admin.id, after: { file: "stores.csv", created: 1 } });
    // Committing the same review again: the catalog changed, so the counts differ.
    const again = await run(importAction, { decision: "commit", type: "stores", file: csvFile(), password: PASSWORD, ...reviewed });
    expect(again.state?.message).toMatch(/would not do exactly what you reviewed/);
    expect(await col(db, "stores").countDocuments({ slug: "test-fixture-imported-shop" })).toBe(1);
  });
it("commit compares the exact file bytes and a fingerprint of the plan, not only the counts", async () => {
    as(acc.admin);
    // Update mode: one existing store gets a new description.
    const updateCsv = "name,slug,website_url,status,description\nTEST FIXTURE Imported Shop,test-fixture-imported-shop,https://www.imported-fixture.example/,draft,TEST FIXTURE first description\n";
    const dry = (await run(importAction, { decision: "dry_run", type: "stores", update: "true", file: csvFile(updateCsv) })).state!.report!;
    expect(dry.counts.stores).toEqual({ create: 0, update: 1, unchanged: 0, skip: 0 });
    const reviewed = { reviewed_hash: dry.hash, reviewed_plan: dry.fingerprint };

    // Same name, same size class, one character different: refused (the bytes are compared, not the name).
    const altered = updateCsv.replace("first", "fIrst");
    const r1 = await run(importAction, { decision: "commit", type: "stores", update: "true", file: csvFile(altered), password: PASSWORD, ...reviewed });
    expect(r1.state?.message).toMatch(/not the file and options you reviewed/);

    // Someone edits the target store after the review. The fresh plan still has
    // exactly one update (same counts), but the record's version changed: refused.
    await col(db, "stores").updateOne({ slug: "test-fixture-imported-shop" }, { $set: { aliases: ["TEST FIXTURE alias"], updatedAt: new Date() } });
    const r2 = await run(importAction, { decision: "commit", type: "stores", update: "true", file: csvFile(updateCsv), password: PASSWORD, ...reviewed });
    expect(r2.state?.report?.counts.stores).toEqual(dry.counts.stores);
    expect(r2.state?.message).toMatch(/would not do exactly what you reviewed/);
    expect((await col(db, "stores").findOne({ slug: "test-fixture-imported-shop" }))!.description).toBeUndefined();

    // A fresh review of the same file commits.
    const dry2 = (await run(importAction, { decision: "dry_run", type: "stores", update: "true", file: csvFile(updateCsv) })).state!.report!;
    expect(dry2.fingerprint).not.toBe(dry.fingerprint);
    const ok = await run(importAction, { decision: "commit", type: "stores", update: "true", file: csvFile(updateCsv), password: PASSWORD, reviewed_hash: dry2.hash, reviewed_plan: dry2.fingerprint });
    expect(ok.state?.report?.committed).toEqual({ created: 0, updated: 1, skipped: 0 });
    expect((await col(db, "stores").findOne({ slug: "test-fixture-imported-shop" }))!.description).toBe("TEST FIXTURE first description");
  });

  it("commit is refused when an option is changed after the dry run, in either direction, and nothing is written", async () => {
    as(acc.admin);
    const csv = "name,slug,website_url,status,description\nTEST FIXTURE Imported Shop,test-fixture-imported-shop,https://www.imported-fixture.example/,draft,TEST FIXTURE option description\n";
    const before = await col(db, "stores").findOne({ slug: "test-fixture-imported-shop" });
    const auditBefore = await col(db, "audit_logs").countDocuments({ action: "import.commit" });

    // Reviewed with updates allowed, committed with updates off.
    const withUpdate = (await run(importAction, { decision: "dry_run", type: "stores", update: "true", file: csvFile(csv) })).state!.report!;
    expect(withUpdate.counts.stores.update).toBe(1);
    const r1 = await run(importAction, { decision: "commit", type: "stores", update: "false", file: csvFile(csv), password: PASSWORD, reviewed_hash: withUpdate.hash, reviewed_plan: withUpdate.fingerprint });
    expect(r1.state?.status).toBe("error");
    expect(r1.state?.message).toMatch(/not the file and options you reviewed/);

    // Reviewed with updates off (the store is skipped), committed with updates on.
    const noUpdate = (await run(importAction, { decision: "dry_run", type: "stores", update: "false", file: csvFile(csv) })).state!.report!;
    expect(noUpdate.counts.stores.update).toBe(0);
    expect(noUpdate.hash).not.toBe(withUpdate.hash);
    expect(noUpdate.fingerprint).not.toBe(withUpdate.fingerprint);
    const r2 = await run(importAction, { decision: "commit", type: "stores", update: "true", file: csvFile(csv), password: PASSWORD, reviewed_hash: noUpdate.hash, reviewed_plan: noUpdate.fingerprint });
    expect(r2.state?.status).toBe("error");
    expect(r2.state?.message).toMatch(/not the file and options you reviewed/);

    // The same file reviewed as a different record type is refused too.
    const r3 = await run(importAction, { decision: "commit", type: "coupons", update: "true", file: csvFile(csv), password: PASSWORD, reviewed_hash: withUpdate.hash, reviewed_plan: withUpdate.fingerprint });
    expect(r3.state?.status).toBe("error");

    expect(await col(db, "stores").findOne({ slug: "test-fixture-imported-shop" })).toEqual(before);
    expect(await col(db, "audit_logs").countDocuments({ action: "import.commit" })).toBe(auditBefore);
  });
});
