/**
 * Phase 8D (D-080): the media library. The real Server Actions and file routes
 * run against the isolated worthacent_test database with real Better Auth
 * sessions. Every image is generated here with sharp (TEST FIXTURE shapes):
 * no third-party image is used. `next/headers` is a request double, so every
 * call is a direct request to the action.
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
import { mediaLibraryReady, resetReadinessForTests } from "@/lib/auth/readiness";
import type { Role } from "@/lib/auth/roles";
import { clearOutbox, listOutbox } from "@/lib/email/outbox";
import { resetAccountEnvCacheForTests } from "@/lib/env";
import { ADMIN_DENIED } from "@/features/admin/guard";
import { deleteMediaAction, saveMediaAction, setMediaStatusAction, uploadMediaAction } from "@/features/admin/media/actions";
import { saveDealAction, saveStoreAction } from "@/features/admin/catalog/actions";
import { deleteMedia, findAttachableMedia, listMedia, mediaUsage, stillAttachable } from "@/features/media/repository";
import { getMediaStorage, MEDIA_BUCKET, variantKey } from "@/features/media/storage";
import { withLibraryDealImages, withLibraryLogos } from "@/features/media/public";
import { createStore } from "@/features/stores/repository";
import { GET as publicFile } from "@/app/media/[publicId]/[file]/route";
import { GET as staffFile } from "@/app/(site)/admin/media/file/[publicId]/[file]/route";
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

function form(values: Record<string, string | string[] | File>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(values)) {
    if (v instanceof File) f.append(k, v);
    else for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  }
  return f;
}

type Result = { redirect?: string; state?: { status: string; message?: string; fieldErrors?: Record<string, string> } };
async function run(action: (p: never, f: FormData) => Promise<unknown>, values: Record<string, string | string[] | File>): Promise<Result> {
  try {
    return { state: (await action({ status: "idle" } as never, form(values))) as never };
  } catch (err) {
    const digest = String((err as { digest?: unknown }).digest ?? "");
    if (digest.startsWith("NEXT_REDIRECT")) return { redirect: digest.split(";")[2] };
    throw err;
  }
}

async function makeAccount(label: Label, role: Role, twoFactor = false): Promise<Account> {
  const email = `p8d-${label}@test.example`;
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

/** A TEST FIXTURE image: a coloured rectangle with a shape, so different seeds give different bytes. */
async function fixtureImage(opts: { width: number; height: number; format: "png" | "jpeg" | "webp"; seed?: number; exif?: boolean }): Promise<Buffer> {
  const seed = opts.seed ?? 1;
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${opts.width}" height="${opts.height}"><rect width="100%" height="100%" fill="rgb(${(seed * 37) % 255},120,${(seed * 91) % 255})"/><circle cx="${opts.width / 2}" cy="${opts.height / 2}" r="${Math.min(opts.width, opts.height) / 3}" fill="#fff"/></svg>`,
  );
  let img = sharp(svg);
  if (opts.exif) img = img.withExif({ IFD0: { Copyright: "TEST FIXTURE", Artist: "TEST FIXTURE camera" } });
  return opts.format === "png" ? img.png().toBuffer() : opts.format === "jpeg" ? img.jpeg().toBuffer() : img.webp().toBuffer();
}

const file = (data: Buffer | string, name: string, type = "image/png") => new File([typeof data === "string" ? data : new Uint8Array(data)], name, { type });

const UPLOAD = { kind: "logo", title: "TEST FIXTURE logo", alt: "TEST FIXTURE circle logo", rights_basis: "own_work", rights_note: "", rights_confirm: "yes" };

async function upload(values: Record<string, string | File>): Promise<Result> {
  return run(uploadMediaAction, { ...UPLOAD, ...values });
}

function routeCtx(publicId: string, fileName: string) {
  return { params: Promise.resolve({ publicId, file: fileName }) };
}

let shop: Awaited<ReturnType<typeof createStore>>;

beforeAll(async () => {
  resetAccountEnvCacheForTests();
  resetAuthForTests();
  resetReadinessForTests();
  db = await freshTestDb();
  acc.member = await makeAccount("member", "user");
  acc.moderator = await makeAccount("moderator", "moderator");
  acc.editor = await makeAccount("editor", "editor");
  acc.admin = await makeAccount("admin", "admin", true);
  shop = await createStore(db, { name: "TEST FIXTURE Media Shop", slug: "test-fixture-media-shop", websiteUrl: "https://www.media-fixture.example/", status: "published", categoryIds: [] });
}, 240_000);

afterAll(async () => {
  await teardown(db);
});

beforeEach(() => {
  tags.updated = [];
});

describe("schema and permissions", () => {
  it("the media collections exist on worthacent_test", async () => {
    expect(await mediaLibraryReady(db)).toBe(true);
  });

  it("refuses guests, members, moderators and forged Origins, with nothing stored", async () => {
    const png = await fixtureImage({ width: 200, height: 200, format: "png", seed: 99 });
    for (const [who, origin] of [[null, ORIGIN], [acc.member, ORIGIN], [acc.moderator, ORIGIN], [acc.editor, "https://attacker.example"]] as const) {
      as(who, origin);
      const r = await upload({ file: file(png, "x.png") });
      expect(r.redirect).toBeUndefined();
      expect(r.state?.status).toBe("error");
    }
    as(acc.moderator);
    expect((await upload({ file: file(png, "x.png") })).state).toEqual(ADMIN_DENIED);
    expect(await col(db, "media").countDocuments()).toBe(0);
    expect(await db.collection(`${MEDIA_BUCKET}.files`).countDocuments()).toBe(0);
  });
});

describe("upload checks", () => {
  it("detects the type from the bytes: SVG, GIF, text renamed .png and an empty file are refused", async () => {
    as(acc.editor);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><script>alert(1)</script></svg>';
    expect((await upload({ file: file(svg, "logo.png", "image/png") })).state?.fieldErrors?.file).toMatch(/JPEG, PNG or WebP/);
    const gif = Buffer.concat([Buffer.from("GIF89a"), Buffer.alloc(100)]);
    expect((await upload({ file: file(gif, "logo.gif", "image/gif") })).state?.fieldErrors?.file).toMatch(/JPEG, PNG or WebP/);
    expect((await upload({ file: file("not an image at all", "photo.jpg", "image/jpeg") })).state?.fieldErrors?.file).toMatch(/JPEG, PNG or WebP/);
    // Right magic bytes, broken body.
    const broken = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
    expect((await upload({ file: file(broken, "broken.png") })).state?.fieldErrors?.file).toMatch(/could not be read/);
    expect((await upload({ file: file(Buffer.alloc(0), "empty.png") })).state?.fieldErrors?.file).toMatch(/Choose an image file/);
    expect(await col(db, "media").countDocuments()).toBe(0);
  });

  it("enforces size and dimension limits per purpose", async () => {
    as(acc.editor);
    const tiny = await fixtureImage({ width: 40, height: 40, format: "png" });
    expect((await upload({ file: file(tiny, "tiny.png") })).state?.fieldErrors?.file).toMatch(/at least 64 × 64/);
    const narrowBanner = await fixtureImage({ width: 800, height: 400, format: "png" });
    expect((await upload({ kind: "banner", file: file(narrowBanner, "banner.png") })).state?.fieldErrors?.file).toMatch(/at least 1200 × 300/);
    const huge = Buffer.concat([await fixtureImage({ width: 100, height: 100, format: "png" }), Buffer.alloc(5 * 1024 * 1024)]);
    expect((await upload({ file: file(huge, "huge.png") })).state?.fieldErrors?.file).toMatch(/largest upload is 5 MB/);
    expect(await col(db, "media").countDocuments()).toBe(0);
  });

  it("requires alt text, a rights basis, a rights note for third-party images, and the confirmation", async () => {
    as(acc.editor);
    const png = await fixtureImage({ width: 200, height: 200, format: "png", seed: 2 });
    const r = await upload({ file: file(png, "a.png"), alt: "", rights_basis: "merchant_permission", rights_note: "", rights_confirm: "" });
    expect(Object.keys(r.state?.fieldErrors ?? {}).sort()).toEqual(["alt", "rights_confirm", "rights_note"]);
    const bad = await upload({ file: file(png, "a.png"), rights_basis: "found_online" });
    expect(bad.state?.fieldErrors?.rights_basis).toBeTruthy();
    expect(await col(db, "media").countDocuments()).toBe(0);
  });
});

let logo: { publicId: string; _id: ObjectId };

describe("upload, processing and storage", () => {
  it("re-encodes to WebP, removes metadata, keeps within the purpose's box, stores both files and audits", async () => {
    as(acc.editor);
    const jpeg = await fixtureImage({ width: 1500, height: 1000, format: "jpeg", seed: 3, exif: true });
    expect((await sharp(jpeg).metadata()).exif).toBeDefined();
    const r = await upload({ file: file(jpeg, "C:\\fakepath\\TEST FIXTURE <logo>.jpg", "image/jpeg"), title: "  TEST   FIXTURE logo  " });
    expect(r.redirect).toMatch(/^\/admin\/media\/[0-9A-Za-z]{12}\/\?saved=uploaded$/);
    const doc = (await col(db, "media").findOne({}))!;
    logo = { publicId: doc.publicId, _id: doc._id };
    expect(doc).toMatchObject({ kind: "logo", status: "draft", title: "TEST FIXTURE logo", rights: { basis: "own_work", confirmedBy: acc.editor.id }, uploadedBy: acc.editor.id });
    expect(doc.original).toEqual({ name: "TEST FIXTURE logo.jpg", type: "image/jpeg", bytes: jpeg.length, width: 1500, height: 1000 });
    expect(doc.file).toMatchObject({ type: "image/webp", width: 512, height: 341 });
    expect(doc.file.bytes).toBeLessThanOrEqual(200 * 1024);
    expect(Math.max(doc.thumb.width, doc.thumb.height)).toBe(320);
    expect(doc.storage.provider).toBe("gridfs");
    const stored = await getMediaStorage(db).get(variantKey(doc.storage.key, "full"));
    const meta = await sharp(stored!.data).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeUndefined();
    expect(await db.collection(`${MEDIA_BUCKET}.files`).countDocuments()).toBe(2);
    const audit = await col(db, "audit_logs").findOne({ action: "media.upload", entityId: doc.publicId });
    expect(audit?.after).toMatchObject({ kind: "logo", rightsBasis: "own_work" });
  });

  it("refuses an exact duplicate and points to the existing item", async () => {
    as(acc.editor);
    const jpeg = await fixtureImage({ width: 1500, height: 1000, format: "jpeg", seed: 3, exif: true });
    const r = await upload({ file: file(jpeg, "again.jpg", "image/jpeg") });
    expect(r.state?.fieldErrors?.file).toContain(logo.publicId);
    expect(await col(db, "media").countDocuments()).toBe(1);
  });

  it("lists and searches the library", async () => {
    as(acc.editor);
    const png = await fixtureImage({ width: 600, height: 600, format: "png", seed: 4 });
    expect((await upload({ kind: "deal_image", title: "TEST FIXTURE product", alt: "TEST FIXTURE product photo", file: file(png, "product.png") })).redirect).toBeTruthy();
    expect((await listMedia(db, { page: 1 })).total).toBe(2);
    expect((await listMedia(db, { page: 1, kind: "deal_image" })).rows.map((m) => m.title)).toEqual(["TEST FIXTURE product"]);
    expect((await listMedia(db, { page: 1, q: "circle" })).rows.map((m) => m.publicId)).toEqual([logo.publicId]);
    expect((await listMedia(db, { page: 1, q: ".*" })).total).toBe(0);
  });
});

describe("who can see a file", () => {
  it("drafts are not public; staff with content.manage can preview them; publishing makes them public", async () => {
    const pub = () => publicFile(new Request(`http://localhost/media/${logo.publicId}/full.webp`), routeCtx(logo.publicId, "full.webp"));
    expect((await pub()).status).toBe(404);
    const staff = (account: Account | null) =>
      staffFile(new Request(`http://localhost/admin/media/file/${logo.publicId}/thumb.webp`, { headers: account ? { cookie: account.cookie } : {} }), routeCtx(logo.publicId, "thumb.webp"));
    expect((await staff(null)).status).toBe(404);
    expect((await staff(acc.member)).status).toBe(404);
    expect((await staff(acc.moderator)).status).toBe(404);
    const preview = await staff(acc.editor);
    expect(preview.status).toBe(200);
    expect(preview.headers.get("content-type")).toBe("image/webp");
    expect(preview.headers.get("cache-control")).toBe("private, no-store");
    expect(preview.headers.get("x-content-type-options")).toBe("nosniff");

    as(acc.editor);
    const doc = (await col(db, "media").findOne({ _id: logo._id }))!;
    expect((await run(setMediaStatusAction, { id: logo.publicId, updated_at: doc.updatedAt.toISOString(), decision: "publish" })).redirect).toMatch(/saved=published/);
    expect(tags.updated).toEqual(expect.arrayContaining(["stores", "deals", "home"]));
    const ok = await pub();
    expect(ok.status).toBe(200);
    expect(ok.headers.get("content-type")).toBe("image/webp");
    expect(ok.headers.get("content-security-policy")).toContain("default-src 'none'");
    const etag = ok.headers.get("etag")!;
    const again = await publicFile(new Request(`http://localhost/media/${logo.publicId}/full.webp`, { headers: { "if-none-match": etag } }), routeCtx(logo.publicId, "full.webp"));
    expect(again.status).toBe(304);
    for (const bad of ["original.jpg", "full.webp.png", "../full.webp"]) {
      expect((await publicFile(new Request("http://localhost/"), routeCtx(logo.publicId, bad))).status).toBe(404);
    }
    expect((await publicFile(new Request("http://localhost/"), routeCtx("not-an-id", "full.webp"))).status).toBe(404);
  });
});

describe("using images in records", () => {
  it("a store logo from the library shows on public pages only while the image is published", async () => {
    as(acc.editor);
    const STORE = { id: shop.publicId, name: shop.name, slug: shop.slug, website_url: shop.websiteUrl, status: "published", aliases: "", description: "" };
    const s0 = (await col(db, "stores").findOne({ _id: shop._id }))!;
    const r = await run(saveStoreAction, { ...STORE, updated_at: s0.updatedAt.toISOString(), logo_media: logo.publicId });
    expect(r.redirect).toMatch(/saved=updated/);
    const s1 = (await col(db, "stores").findOne({ _id: shop._id }))!;
    expect(s1.logoMediaId?.equals(logo._id)).toBe(true);
    const [shown] = await withLibraryLogos(db, [s1]);
    expect(shown.logoUrl).toBe(`/media/${logo.publicId}/full.webp`);
    expect("logoMediaId" in shown).toBe(false);

    // Wrong purpose and unknown ids are refused.
    const product = (await col(db, "media").findOne({ kind: "deal_image" }))!;
    const wrong = await run(saveStoreAction, { ...STORE, updated_at: s1.updatedAt.toISOString(), logo_media: product.publicId });
    expect(wrong.state?.fieldErrors?.logo_media).toMatch(/different purpose/);

    // Back to draft: the store falls back to its initials (no logo).
    const m = (await col(db, "media").findOne({ _id: logo._id }))!;
    await run(setMediaStatusAction, { id: logo.publicId, updated_at: m.updatedAt.toISOString(), decision: "unpublish" });
    const [hidden] = await withLibraryLogos(db, [s1]);
    expect(hidden.logoUrl).toBeUndefined();
  });

  it("a deal image from the library: description defaults to the image's alt text; URL and library together are refused", async () => {
    as(acc.editor);
    const product = (await col(db, "media").findOne({ kind: "deal_image" }))!;
    const DEAL = { store_slug: shop.slug, title: "TEST FIXTURE media deal", product_name: "TEST FIXTURE product", destination_url: "https://www.media-fixture.example/p/1", status: "published" };
    const both = await run(saveDealAction, { ...DEAL, image_media: product.publicId, image_url: "https://images.example/x.png", image_alt: "x" });
    expect(both.state?.fieldErrors?.image_media ?? both.state?.fieldErrors?.image_url).toBeTruthy();
    const r = await run(saveDealAction, { ...DEAL, image_media: product.publicId, image_alt: "" });
    expect(r.redirect).toMatch(/saved=created/);
    const deal = (await col(db, "deals").findOne({ title: "TEST FIXTURE media deal" }))!;
    expect(deal.images).toEqual([{ mediaId: product._id, alt: "TEST FIXTURE product photo" }]);
    expect((await withLibraryDealImages(db, [deal]))[0].images).toEqual([]);
    await run(setMediaStatusAction, { id: product.publicId, updated_at: product.updatedAt.toISOString(), decision: "publish" });
    expect((await withLibraryDealImages(db, [deal]))[0].images).toEqual([{ url: `/media/${product.publicId}/full.webp`, alt: "TEST FIXTURE product photo" }]);
    expect((await mediaUsage(db, product._id)).map((u) => u.where)).toEqual(["deal"]);
  });
});

describe("archiving and deleting", () => {
  it("an image in use cannot be archived or deleted; once unused it is deleted with its files after the password", async () => {
    as(acc.editor);
    let m = (await col(db, "media").findOne({ _id: logo._id }))!;
    expect((await run(setMediaStatusAction, { id: logo.publicId, updated_at: m.updatedAt.toISOString(), decision: "archive" })).state?.message).toMatch(/used by 1 record/);
    const inUse = await run(deleteMediaAction, { id: logo.publicId, updated_at: m.updatedAt.toISOString(), password: PASSWORD });
    expect(inUse.state?.message).toMatch(/cannot be deleted/);
    expect((await col(db, "media").findOne({ _id: logo._id }))!.status).toBe("draft");

    // Remove it from the store, then delete.
    const s = (await col(db, "stores").findOne({ _id: shop._id }))!;
    await run(saveStoreAction, { id: shop.publicId, updated_at: s.updatedAt.toISOString(), name: shop.name, slug: shop.slug, website_url: shop.websiteUrl, status: "published", aliases: "", description: "", logo_media: "" });
    expect((await col(db, "stores").findOne({ _id: shop._id }))!.logoMediaId).toBeUndefined();
    m = (await col(db, "media").findOne({ _id: logo._id }))!;
    expect((await run(deleteMediaAction, { id: logo.publicId, updated_at: m.updatedAt.toISOString(), password: "wrong password" })).state?.fieldErrors?.password).toMatch(/incorrect/);
    const done = await run(deleteMediaAction, { id: logo.publicId, updated_at: m.updatedAt.toISOString(), password: PASSWORD });
    expect(done.redirect).toBe("/admin/media/?saved=deleted");
    expect(await col(db, "media").findOne({ _id: logo._id })).toBeNull();
    expect(await db.collection(`${MEDIA_BUCKET}.files`).countDocuments({ filename: new RegExp(`^${m.storage.key}/`) })).toBe(0);
    expect(await col(db, "audit_logs").countDocuments({ action: "media.delete", entityId: logo.publicId })).toBe(1);
  });

  it("an item being deleted cannot be attached, and an attachment made just before is detected", async () => {
    as(acc.editor);
    const png = await fixtureImage({ width: 300, height: 300, format: "png", seed: 7 });
    await upload({ file: file(png, "race.png"), title: "TEST FIXTURE race" });
    const doc = (await col(db, "media").findOne({ title: "TEST FIXTURE race" }))!;
    // Simulate the first step of a delete running.
    await col(db, "media").updateOne({ _id: doc._id }, { $set: { status: "deleting" } });
    expect((await findAttachableMedia(db, doc.publicId, "logo")).ok).toBe(false);
    expect(await stillAttachable(db, doc._id)).toBe(false);
    await col(db, "media").updateOne({ _id: doc._id }, { $set: { status: "draft" } });
    // A concurrent delete sees a reference and keeps the item.
    await col(db, "stores").updateOne({ _id: shop._id }, { $set: { logoMediaId: doc._id } });
    const res = await deleteMedia(db, getMediaStorage(db), doc, doc.updatedAt);
    expect(res).toMatchObject({ ok: false, reason: "in_use" });
    expect((await col(db, "media").findOne({ _id: doc._id }))!.status).toBe("draft");
    // A stale version is refused.
    await col(db, "stores").updateOne({ _id: shop._id }, { $unset: { logoMediaId: "" } });
    expect(await deleteMedia(db, getMediaStorage(db), doc, new Date(0))).toEqual({ ok: false, reason: "conflict" });
  });

  it("changing the rights details needs the confirmation again and is audited", async () => {
    as(acc.editor);
    const doc = (await col(db, "media").findOne({ title: "TEST FIXTURE race" }))!;
    const base = { id: doc.publicId, updated_at: doc.updatedAt.toISOString(), title: doc.title, alt: doc.alt, attribution: "" };
    const r = await run(saveMediaAction, { ...base, rights_basis: "licensed", rights_note: "TEST FIXTURE licence 123, kept in the shared drive" });
    expect(r.state?.fieldErrors?.rights_confirm).toBeTruthy();
    const ok = await run(saveMediaAction, { ...base, rights_basis: "licensed", rights_note: "TEST FIXTURE licence 123, kept in the shared drive", rights_confirm: "yes", attribution: "TEST FIXTURE credit" });
    expect(ok.redirect).toMatch(/saved=updated/);
    const after = (await col(db, "media").findOne({ _id: doc._id }))!;
    expect(after.rights).toMatchObject({ basis: "licensed", confirmedBy: acc.editor.id });
    expect(after.attribution).toBe("TEST FIXTURE credit");
    const audit = await col(db, "audit_logs").findOne({ action: "media.update", entityId: doc.publicId });
    expect(audit?.after).toMatchObject({ rightsBasis: "licensed", attribution: "TEST FIXTURE credit" });
    // A title-only edit does not need the confirmation.
    const again = (await col(db, "media").findOne({ _id: doc._id }))!;
    const titleOnly = await run(saveMediaAction, { ...base, updated_at: again.updatedAt.toISOString(), title: "TEST FIXTURE race renamed", rights_basis: "licensed", rights_note: "TEST FIXTURE licence 123, kept in the shared drive", attribution: "TEST FIXTURE credit" });
    expect(titleOnly.redirect).toMatch(/saved=updated/);
  });
});
