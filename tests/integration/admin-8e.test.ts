/**
 * Phase 8E (D-081): articles, authors, public content visibility, SEO
 * settings, redirects, the audit-log viewer and its export. The real Server
 * Actions and routes run against the isolated worthacent_test database with
 * real Better Auth sessions. Every article, author and image here is a TEST
 * FIXTURE created by this file; none of it is real content.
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
import { contentReady, resetReadinessForTests } from "@/lib/auth/readiness";
import type { Role } from "@/lib/auth/roles";
import { clearOutbox, listOutbox } from "@/lib/email/outbox";
import { resetAccountEnvCacheForTests } from "@/lib/env";
import { ADMIN_DENIED } from "@/features/admin/guard";
import { deleteArticleAction, deleteAuthorAction, saveArticleAction, saveAuthorAction } from "@/features/admin/content/actions";
import { saveSeoAction } from "@/features/admin/seo/actions";
import { saveRedirectAction } from "@/features/admin/redirects/actions";
import { auditFilter, listAudit, parseAuditFilters } from "@/features/admin/audit/queries";
import { deleteMediaAction, setMediaStatusAction, uploadMediaAction } from "@/features/admin/media/actions";
import { mediaUsage } from "@/features/media/repository";
import { findPublicArticle, findPublicAuthor, listPublicArticles } from "@/features/content/public";
import { loadPageSeo } from "@/features/seo/overrides";
import { loadHomeData } from "@/features/home/queries";
import { loadActiveRedirects } from "@/features/redirects/repository";
import { createStore } from "@/features/stores/repository";
import { GET as auditExport } from "@/app/(site)/admin/audit-logs/export/route";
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
  const email = `p8e-${label}@test.example`;
  const auth = await getAuth();
  clearOutbox();
  await auth.api.signUpEmail({ body: { name: `P8E ${label}`, email, password: PASSWORD }, headers: new Headers({ origin: ORIGIN, "user-agent": UA }) });
  const link = listOutbox().find((m) => m.to === email && m.kind === "verify-email")!.actionUrl!;
  await auth.api.verifyEmail({ query: { token: new URLSearchParams(new URL(link).hash.slice(1)).get("token")! }, headers: new Headers({ origin: ORIGIN }) });
  const user = await col(db, "users").findOneAndUpdate({ email }, { $set: { role } }, { returnDocument: "after" });
  const res = await auth.api.signInEmail({ body: { email, password: PASSWORD }, headers: new Headers({ origin: ORIGIN, "user-agent": UA }), returnHeaders: true });
  if (twoFactor) await col(db, "users").updateOne({ email }, { $set: { twoFactorEnabled: true } });
  return { email, cookie: cookiesFrom(res), id: user!._id };
}
const BODY = "TEST FIXTURE paragraph about comparing coupon terms before checkout. ".repeat(6);
const CONSENT = "TEST FIXTURE: agreed in writing; kept in the editorial records.";

async function fixtureImage(width: number, height: number, seed: number): Promise<File> {
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="rgb(${(seed * 37) % 255},90,${(seed * 91) % 255})"/></svg>`);
  return new File([new Uint8Array(await sharp(svg).png().toBuffer())], `fixture-${seed}.png`, { type: "image/png" });
}

const idFrom = (redirect: string | undefined, base: string) => new RegExp(`^/admin/${base}/([a-f0-9]{24})/\\?saved=`).exec(redirect ?? "")?.[1] ?? "";

async function articleForm(id: string, overrides: Record<string, string | string[]> = {}) {
  const a = await col(db, "articles").findOne({ _id: new ObjectId(id) });
  return {
    id,
    updated_at: a!.updatedAt.toISOString(),
    kind: a!.kind,
    title: a!.title,
    slug: a!.slug,
    excerpt: a!.excerpt,
    body: a!.body,
    author_ids: a!.authorIds.map((x) => x.toHexString()),
    status: a!.status,
    sources: a!.sources.map((s) => `${s.label} | ${s.url}`).join("\n"),
    ...overrides,
  };
}

async function authorForm(id: string, overrides: Record<string, string> = {}) {
  const a = await col(db, "authors").findOne({ _id: new ObjectId(id) });
  return { id, updated_at: a!.updatedAt.toISOString(), name: a!.name, slug: a!.slug, bio: a!.bio, links: "", status: a!.status, ...overrides };
}

let shop: Awaited<ReturnType<typeof createStore>>;
let authorId = "";
let articleId = "";

beforeAll(async () => {
  resetAccountEnvCacheForTests();
  resetAuthForTests();
  resetReadinessForTests();
  db = await freshTestDb();
  acc.member = await makeAccount("member", "user");
  acc.moderator = await makeAccount("moderator", "moderator");
  acc.editor = await makeAccount("editor", "editor");
  acc.admin = await makeAccount("admin", "admin", true);
  shop = await createStore(db, { name: "TEST FIXTURE Content Shop", slug: "test-fixture-content-shop", websiteUrl: "https://www.content-fixture.example/", status: "published", categoryIds: [] });
}, 240_000);

afterAll(async () => {
  await teardown(db);
});

beforeEach(() => {
  tags.updated = [];
});

describe("schema", () => {
  it("db:init creates the articles, authors and seo_metadata collections", async () => {
    expect(await contentReady(db)).toBe(true);
    const names = (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name);
    expect(names).toEqual(expect.arrayContaining(["articles", "authors", "seo_metadata"]));
  });

  it("the validators refuse a published author without consent and a published article without an author", async () => {
    const now = new Date();
    await expect(col(db, "authors").insertOne({ _id: new ObjectId(), slug: "no-consent", name: "N", bio: "", links: [], status: "published", createdBy: acc.admin.id, createdAt: now, updatedAt: now })).rejects.toMatchObject({ code: 121 });
    await expect(
      col(db, "articles").insertOne({ _id: new ObjectId(), slug: "no-author", kind: "guide", title: "T", excerpt: "E", body: "", authorIds: [], featured: false, status: "published", publishedAt: now, contentUpdatedAt: now, sources: [], createdBy: acc.admin.id, createdAt: now, updatedAt: now }),
    ).rejects.toMatchObject({ code: 121 });
  });
});

describe("permissions", () => {
  it("members and moderators cannot write content; editors cannot change SEO or redirects", async () => {
    for (const who of [acc.member, acc.moderator]) {
      as(who);
      expect((await run(saveArticleAction, { kind: "guide", title: "T", status: "draft" })).state).toEqual(ADMIN_DENIED);
      expect((await run(saveAuthorAction, { name: "N", status: "draft" })).state).toEqual(ADMIN_DENIED);
    }
    as(acc.editor);
    expect((await run(saveSeoAction, { key: "home", title: "T" })).state).toEqual(ADMIN_DENIED);
    expect((await run(saveRedirectAction, { from_path: "/store/x/", to_path: "/stores/", active: "true", password: PASSWORD })).state).toEqual(ADMIN_DENIED);
    as(acc.editor, "https://attacker.example");
    expect((await run(saveArticleAction, { kind: "guide", title: "T", status: "draft" })).state?.status).toBe("error");
    expect(await col(db, "articles").countDocuments()).toBe(0);
  });
});

describe("authors and consent (D-047)", () => {
  it("a profile is published only after consent is recorded, once, with who and when", async () => {
    as(acc.editor);
    const created = await run(saveAuthorAction, { name: "TEST FIXTURE Author", bio: "TEST FIXTURE bio.", status: "draft" });
    authorId = idFrom(created.redirect, "authors");
    expect(authorId).not.toBe("");
    const refused = await run(saveAuthorAction, await authorForm(authorId, { status: "published" }));
    expect(refused.state?.fieldErrors?.consent_confirm).toMatch(/consent/);
    const ok = await run(saveAuthorAction, await authorForm(authorId, { status: "published", consent_confirm: "yes", consent_note: CONSENT }));
    expect(ok.redirect).toBe(`/admin/authors/${authorId}/?saved=updated`);
    const doc = await col(db, "authors").findOne({ _id: new ObjectId(authorId) });
    expect(doc?.consent).toMatchObject({ confirmedBy: acc.editor.id, note: CONSENT });
    expect(await col(db, "audit_logs").findOne({ action: "author.consent", entityId: authorId })).not.toBeNull();
    // A later save never replaces recorded consent.
    await run(saveAuthorAction, await authorForm(authorId, { consent_confirm: "yes", consent_note: "A different TEST FIXTURE note here." }));
    expect((await col(db, "authors").findOne({ _id: new ObjectId(authorId) }))?.consent?.note).toBe(CONSENT);
    // No article yet, so the author page is not public.
    expect(await findPublicAuthor(db, "test-fixture-author")).toBeNull();
  });
});

describe("articles", () => {
  it("publishing needs published authors, a summary and a real body; then the article is public everywhere", async () => {
    as(acc.editor);
    const draftAuthor = idFrom((await run(saveAuthorAction, { name: "TEST FIXTURE Draft Author", status: "draft" })).redirect, "authors");
    const created = await run(saveArticleAction, { kind: "research", title: "TEST FIXTURE Coupon Study", status: "draft", author_ids: [draftAuthor], body: "<script>alert(1)</script>" });
    articleId = idFrom(created.redirect, "articles");
    expect(articleId).not.toBe("");
    expect(tags.updated).toEqual(expect.arrayContaining(["articles", "home"]));
    let r = await run(saveArticleAction, await articleForm(articleId, { status: "published", body: BODY, excerpt: "TEST FIXTURE summary." }));
    expect(r.state?.fieldErrors?.author_ids).toMatch(/published profile/);
    r = await run(saveArticleAction, await articleForm(articleId, { status: "published", author_ids: [authorId], body: BODY }));
    expect(r.state?.fieldErrors?.excerpt).toMatch(/summary/);
    r = await run(saveArticleAction, await articleForm(articleId, { status: "published", author_ids: [authorId], excerpt: "TEST FIXTURE summary." }));
    expect(r.state?.fieldErrors?.body).toMatch(/at least 300/);
    const stale = await articleForm(articleId);
    r = await run(saveArticleAction, await articleForm(articleId, { status: "published", author_ids: [authorId], excerpt: "TEST FIXTURE summary.", body: BODY, sources: "TEST FIXTURE source | https://example.com/study", featured: "true" }));
    expect(r.redirect).toBe(`/admin/articles/${articleId}/?saved=updated`);
    const doc = await col(db, "articles").findOne({ _id: new ObjectId(articleId) });
    expect(doc?.publishedAt).toBeInstanceOf(Date);
    expect(await col(db, "audit_logs").findOne({ action: "article.publish", entityId: articleId })).not.toBeNull();
    // A form loaded before that save is refused.
    expect((await run(saveArticleAction, { ...stale, title: "Overwrite" })).state?.message).toMatch(/Someone else changed this record/);

    const pub = await findPublicArticle(db, "test-fixture-coupon-study");
    expect(pub).toMatchObject({ kind: "research", authors: [{ slug: "test-fixture-author", name: "TEST FIXTURE Author" }], sources: [{ label: "TEST FIXTURE source" }] });
    expect((await listPublicArticles(db, { kind: "research" })).total).toBe(1);
    expect((await listPublicArticles(db, { kind: "guide" })).total).toBe(0);
    expect((await findPublicAuthor(db, "test-fixture-author"))?.total).toBe(1);
    const home = await loadHomeData(db);
    expect(home.guides.map((g) => g.slug)).toEqual(["test-fixture-coupon-study"]);
  });

  it("an author with published articles cannot be unpublished; a draft with articles cannot be deleted", async () => {
    as(acc.editor);
    const r = await run(saveAuthorAction, await authorForm(authorId, { status: "archived" }));
    expect(r.state?.fieldErrors?.status).toMatch(/published articles/);
    const a = await col(db, "authors").findOne({ _id: new ObjectId(authorId) });
    expect((await run(deleteAuthorAction, { id: authorId, updated_at: a!.updatedAt.toISOString(), password: PASSWORD })).state?.message).toMatch(/Only a draft/);
  });

  it("a slug change on a published article leaves a 301 from the old address", async () => {
    as(acc.editor);
    const r = await run(saveArticleAction, await articleForm(articleId, { slug: "test-fixture-coupon-study-2026" }));
    expect(r.redirect).toMatch(/saved=updated/);
    expect((await loadActiveRedirects(db)).get("/blog/test-fixture-coupon-study/")).toEqual({ toPath: "/blog/test-fixture-coupon-study-2026/", statusCode: 301 });
    expect(tags.updated).toEqual(expect.arrayContaining(["article:test-fixture-coupon-study", "article:test-fixture-coupon-study-2026"]));
  });

  it("only never-published drafts are deleted, after the password", async () => {
    as(acc.editor);
    const pub = await col(db, "articles").findOne({ _id: new ObjectId(articleId) });
    expect((await run(deleteArticleAction, { id: articleId, updated_at: pub!.updatedAt.toISOString(), password: PASSWORD })).state?.message).toMatch(/Only a draft/);
    const draftId = idFrom((await run(saveArticleAction, { kind: "guide", title: "TEST FIXTURE Throwaway", status: "draft" })).redirect, "articles");
    const d = await col(db, "articles").findOne({ _id: new ObjectId(draftId) });
    expect((await run(deleteArticleAction, { id: draftId, updated_at: d!.updatedAt.toISOString(), password: "wrong password" })).state?.fieldErrors?.password).toMatch(/incorrect/);
    expect((await run(deleteArticleAction, { id: draftId, updated_at: d!.updatedAt.toISOString(), password: PASSWORD })).redirect).toBe("/admin/articles/?saved=draft_deleted");
    expect(await col(db, "articles").countDocuments({ _id: d!._id })).toBe(0);
    expect(await col(db, "audit_logs").findOne({ action: "article.delete", entityId: draftId })).not.toBeNull();
  });

  it("a featured image shows publicly only once published, and cannot be deleted while in use", async () => {
    as(acc.editor);
    const up = await run(uploadMediaAction, { kind: "article_image", file: await fixtureImage(800, 400, 5), title: "TEST FIXTURE article image", alt: "TEST FIXTURE coloured rectangle", rights_basis: "own_work", rights_note: "", rights_confirm: "yes" });
    const publicId = /^\/admin\/media\/([0-9A-Za-z]{12})\//.exec(up.redirect ?? "")?.[1] ?? "";
    expect(publicId).not.toBe("");
    const wrongKind = await run(saveArticleAction, await articleForm(articleId, { featured_media: "AAAAAAAAAAAA" }));
    expect(wrongKind.state?.fieldErrors?.featured_media).toBeTruthy();
    expect((await run(saveArticleAction, await articleForm(articleId, { featured_media: publicId }))).redirect).toMatch(/saved=updated/);
    const media = await col(db, "media").findOne({ publicId });
    expect((await col(db, "articles").findOne({ _id: new ObjectId(articleId) }))?.featuredMediaId?.equals(media!._id)).toBe(true);
    expect((await findPublicArticle(db, "test-fixture-coupon-study-2026"))?.image).toBeUndefined();
    await run(setMediaStatusAction, { id: publicId, updated_at: media!.updatedAt.toISOString(), decision: "publish" });
    expect((await findPublicArticle(db, "test-fixture-coupon-study-2026"))?.image?.src).toBe(`/media/${publicId}/full.webp`);
    expect((await mediaUsage(db, media!._id)).map((u) => u.where)).toEqual(["article"]);
    const m2 = await col(db, "media").findOne({ publicId });
    const del = await run(deleteMediaAction, { id: publicId, updated_at: m2!.updatedAt.toISOString(), password: PASSWORD });
    expect(del.state?.status).toBe("error");
    expect(await col(db, "media").countDocuments({ publicId })).toBe(1);
  });
});

describe("SEO settings", () => {
  it("validate canonical paths and images, save with an audit entry, refresh the cache and refuse stale forms", async () => {
    as(acc.admin);
    const bad = await run(saveSeoAction, { key: "home", canonical_path: "https://evil.example/", title: "x".repeat(71), social_media: "AAAAAAAAAAAA" });
    expect(Object.keys(bad.state?.fieldErrors ?? {}).sort()).toEqual(["canonical_path", "social_media", "title"]);
    expect((await run(saveSeoAction, { key: "nope", title: "T" })).state).toEqual(ADMIN_DENIED);
    const ok = await run(saveSeoAction, { key: "home", title: "TEST FIXTURE home title", description: "TEST FIXTURE description.", canonical_path: "/", sitemap: "true" });
    expect(ok.redirect).toBe("/admin/seo/home/?saved=seo_saved");
    expect(tags.updated).toEqual(expect.arrayContaining(["seo", "seo:home"]));
    expect(await loadPageSeo("home")).toMatchObject({ title: "TEST FIXTURE home title", canonicalPath: "/", noindex: false });
    const audit = await col(db, "audit_logs").findOne({ action: "seo.update", entityId: "home" });
    expect(audit?.after).toMatchObject({ title: "TEST FIXTURE home title", sitemap: true });
    // A form that loaded no settings (or an older version) is refused.
    expect((await run(saveSeoAction, { key: "home", title: "Overwrite" })).state?.message).toMatch(/Someone else changed this record/);
  });
});

describe("redirects", () => {
  it("need the password, refuse live pages, loops and chains, and repoint older redirects", async () => {
    as(acc.admin);
    expect((await run(saveRedirectAction, { from_path: "/store/old-fixture/", to_path: "/store/new-fixture/", status_code: "301", active: "true", password: "wrong password" })).state?.fieldErrors?.password).toMatch(/incorrect/);
    expect((await run(saveRedirectAction, { from_path: "/stores/", to_path: "/deals/", active: "true", password: PASSWORD })).state?.fieldErrors?.from_path).toMatch(/only on store/);
    expect((await run(saveRedirectAction, { from_path: "/store/x/", to_path: "https://evil.example/", active: "true", password: PASSWORD })).state?.fieldErrors?.to_path).toBeTruthy();
    expect((await run(saveRedirectAction, { from_path: `/store/${shop.slug}/`, to_path: "/stores/", active: "true", password: PASSWORD })).state?.fieldErrors?.from_path).toMatch(/published page/);

    const first = await run(saveRedirectAction, { from_path: "/store/old-fixture", to_path: "/store/new-fixture/", status_code: "301", active: "true", password: PASSWORD });
    expect(first.redirect).toMatch(/^\/admin\/redirects\/[a-f0-9]{24}\/\?saved=redirect_saved$/);
    expect((await loadActiveRedirects(db)).get("/store/old-fixture/")).toEqual({ toPath: "/store/new-fixture/", statusCode: 301 });
    expect((await run(saveRedirectAction, { from_path: "/store/new-fixture/", to_path: "/store/old-fixture/", active: "true", password: PASSWORD })).state?.fieldErrors?.to_path).toMatch(/loop/);
    expect((await run(saveRedirectAction, { from_path: "/deal/other-fixture/", to_path: "/store/old-fixture/", active: "true", password: PASSWORD })).state?.fieldErrors?.to_path).toMatch(/itself redirects to \/store\/new-fixture\//);
    expect((await run(saveRedirectAction, { from_path: "/store/old-fixture/", to_path: "/stores/", active: "true", password: PASSWORD })).state?.fieldErrors?.from_path).toMatch(/already exists/);
    // Moving the target on: the older redirect is repointed, so there is never a chain.
    const second = await run(saveRedirectAction, { from_path: "/store/new-fixture/", to_path: "/store/newest-fixture/", status_code: "308", active: "true", password: PASSWORD });
    expect(second.redirect).toMatch(/saved=redirect_saved/);
    const table = await loadActiveRedirects(db);
    expect(table.get("/store/old-fixture/")?.toPath).toBe("/store/newest-fixture/");
    expect(table.get("/store/new-fixture/")).toEqual({ toPath: "/store/newest-fixture/", statusCode: 308 });
    const doc = await col(db, "redirects").findOne({ fromPath: "/store/new-fixture/" });
    const off = await run(saveRedirectAction, { id: doc!._id.toHexString(), updated_at: doc!.updatedAt.toISOString(), to_path: "/store/newest-fixture/", status_code: "308", active: "", password: PASSWORD });
    expect(off.redirect).toMatch(/saved=redirect_saved/);
    expect((await loadActiveRedirects(db)).has("/store/new-fixture/")).toBe(false);
    expect(await col(db, "audit_logs").countDocuments({ entity: "redirect", action: { $in: ["redirect.create", "redirect.deactivate"] } })).toBe(3);
  });
});

describe("audit-log viewer", () => {
  it("shows editors only their own entries; administrators see everyone's", async () => {
    const own = await listAudit(db, auditFilter(parseAuditFilters({}), acc.editor.id.toHexString()), 1);
    expect(own.total).toBeGreaterThan(0);
    expect(new Set(own.rows.map((r) => r.actorId))).toEqual(new Set([acc.editor.id.toHexString()]));
    const all = await listAudit(db, auditFilter(parseAuditFilters({ action: "redirect." }), null), 1);
    expect(all.rows.every((r) => r.action.startsWith("redirect.") && r.actor === "P8E admin")).toBe(true);
  });

  it("exports CSV to administrators only, with account ids instead of names or email addresses", async () => {
    const url = "http://127.0.0.1:3999/admin/audit-logs/export/?entity=article";
    for (const who of [acc.member, acc.moderator, acc.editor]) {
      expect((await auditExport(new Request(url, { headers: { cookie: who.cookie, "user-agent": UA } }))).status).toBe(404);
    }
    const res = await auditExport(new Request(url, { headers: { cookie: acc.admin.cookie, "user-agent": UA } }));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toMatch(/text\/csv/);
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // UTF-8 byte-order mark, for spreadsheet apps
    const text = new TextDecoder().decode(bytes.slice(3));
    expect(text.startsWith("created_at,actor_id,action,entity,entity_id,before,after\r\n")).toBe(true);
    expect(text).toContain(acc.editor.id.toHexString());
    expect(text).not.toMatch(/@test\.example|P8E editor/);
    expect(text.split("\r\n").filter(Boolean).slice(1).every((l) => l.includes(",article,"))).toBe(true);
    expect(await col(db, "audit_logs").findOne({ action: "audit.export", actorId: acc.admin.id })).not.toBeNull();
  });
});
