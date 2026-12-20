/**
 * Phase 8E (D-081): pure rules behind articles, authors, SEO settings and
 * redirects. No article or author here is real content: they are TEST FIXTURE
 * values that never reach a database.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown, markdownText, parseBlocks, safeHref } from "@/features/content/markdown";
import { parseArticleForm, parseAuthorForm, linkText } from "@/features/admin/content/form";
import { checkInternalTarget, checkRedirectSource, normalizePath, sourceRecord } from "@/features/admin/redirects/rules";
import { auditFilter, parseAuditFilters } from "@/features/admin/audit/queries";
import { SEO_PAGE_KEYS, SEO_PAGES, splitLinkLine } from "@/features/content/limits";
import { ADMIN_SECTIONS } from "@/features/admin/sections";
import { generatedSeo } from "@/features/seo/generated";

const html = (src: string) => renderToStaticMarkup(createElement(Markdown, { source: src }));

describe("safe Markdown", () => {
  it("shows raw HTML as text, never as markup", () => {
    const out = html('<script>alert(1)</script>\n\n<img src=x onerror="alert(1)">');
    expect(out).not.toContain("<script");
    expect(out).not.toContain("<img");
    expect(out).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("keeps only https links and paths on this site", () => {
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("JaVaScRiPt:alert(1)")).toBeNull();
    expect(safeHref("data:text/html,<b>x</b>")).toBeNull();
    expect(safeHref("http://example.com/")).toBeNull();
    expect(safeHref("//evil.example/")).toBeNull();
    expect(safeHref("/stores/")).toEqual({ href: "/stores/", external: false });
    expect(safeHref("https://example.com/a")?.external).toBe(true);
    const out = html("[bad](javascript:alert(1)) and [good](https://example.com/) and [ours](/deals/)");
    expect(out).not.toContain("javascript:");
    expect(out).toContain('href="https://example.com/"');
    expect(out).toContain('rel="nofollow noopener noreferrer"');
    expect(out).toContain('href="/deals/"');
  });

  it("reads link targets with balanced parentheses, leaving no stray text", () => {
    const bad = html("[a script link](javascript:alert(1)) end");
    expect(bad).not.toContain("javascript:");
    expect(bad).toContain("a script link end");
    expect(html("[Coupon](https://en.wikipedia.org/wiki/Coupon_(disambiguation))")).toContain('href="https://en.wikipedia.org/wiki/Coupon_(disambiguation)"');
  });

  it("renders headings below the page title, lists, quotes and emphasis", () => {
    const out = html("# Top\n\n### Sub\n\n- one\n- two\n\n1. first\n\n> quoted\n\nSome **bold** and *italic* and `code`.");
    expect(out).not.toContain("<h1");
    expect(out).toContain("<h2");
    expect(out).toContain("<h3");
    expect(out).toContain("<ul");
    expect(out).toContain("<ol");
    expect(out).toContain("<blockquote");
    expect(out).toContain("<strong>bold</strong>");
    expect(out).toContain("<em>italic</em>");
    expect(out).toContain("<code>code</code>");
  });

  it("shows images as their alt text and counts plain text", () => {
    expect(html("![a chart](https://example.com/x.png)")).not.toContain("<img");
    expect(markdownText("## Title\n\n- **one**\n- [two](https://example.com/)\n\n---")).toBe("Title one two");
    expect(parseBlocks("```\n<b>x</b>\n```")[0]).toEqual({ t: "code", text: "<b>x</b>" });
  });
});

function form(values: Record<string, string | string[]>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(values)) for (const x of Array.isArray(v) ? v : [v]) fd.append(k, x);
  return fd;
}

const BODY = "This is a TEST FIXTURE body. ".repeat(15);

describe("article form", () => {
  it("accepts a draft without a body and generates the slug from the title", () => {
    const r = parseArticleForm(form({ kind: "guide", title: "  How to  stack  coupons ", status: "draft" }));
    expect(r.ok && r.value).toMatchObject({ title: "How to stack coupons", slug: "how-to-stack-coupons", authorIds: [], featured: false, seo: {} });
  });

  it("refuses to publish a stub body", () => {
    const r = parseArticleForm(form({ kind: "guide", title: "T", status: "published", body: "Too short." }));
    expect(!r.ok && r.errors.body).toMatch(/at least 300 characters/);
    expect(parseArticleForm(form({ kind: "guide", title: "T", status: "published", body: BODY })).ok).toBe(true);
  });

  it("validates kind, status, slug, authors and sources", () => {
    const r = parseArticleForm(form({ kind: "news", title: "T", status: "live", slug: "Bad Slug!", author_ids: ["x", "a".repeat(24)], sources: "No pipe here" }));
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["kind", "slug", "sources", "status"]);
    const six = Array.from({ length: 6 }, (_, i) => i.toString(16).padStart(24, "0"));
    expect(!parseArticleForm(form({ kind: "guide", title: "T", status: "draft", author_ids: six })).ok).toBe(true);
    const bad = parseArticleForm(form({ kind: "guide", title: "T", status: "draft", sources: "Report | http://example.com/" }));
    expect(!bad.ok && bad.errors.sources).toMatch(/Line 1: the address must start with https/);
    const good = parseArticleForm(form({ kind: "research", title: "T", status: "draft", sources: "A report | https://example.com/r\n\nB | https://example.org/", seo_title: "S", seo_noindex: "true", featured: "true" }));
    expect(good.ok && good.value).toMatchObject({ kind: "research", featured: true, sources: [{ label: "A report", url: "https://example.com/r" }, { label: "B", url: "https://example.org/" }], seo: { title: "S", noindex: true } });
  });

  it("refuses control characters and over-long fields", () => {
    expect(parseArticleForm(form({ kind: "guide", title: "T\u0007", status: "draft" })).ok).toBe(false);
    expect(parseArticleForm(form({ kind: "guide", title: "x".repeat(151), status: "draft" })).ok).toBe(false);
    expect(parseArticleForm(form({ kind: "guide", title: "T", status: "draft", seo_description: "x".repeat(171) })).ok).toBe(false);
  });
});

describe("author form and consent", () => {
  it("records consent only with the box ticked and a real note", () => {
    const ok = parseAuthorForm(form({ name: "Test Fixture Person", status: "draft", consent_confirm: "yes", consent_note: "Agreed in writing; kept in editorial records." }), false);
    expect(ok.ok && ok.value).toMatchObject({ slug: "test-fixture-person", consentNote: "Agreed in writing; kept in editorial records." });
    const short = parseAuthorForm(form({ name: "N", status: "draft", consent_confirm: "yes", consent_note: "ok" }), false);
    expect(!short.ok && short.errors.consent_note).toBeTruthy();
    const unticked = parseAuthorForm(form({ name: "N", status: "draft", consent_note: "Agreed in writing on a date." }), false);
    expect(!unticked.ok && unticked.errors.consent_confirm).toBeTruthy();
  });

  it("never re-records consent that already exists", () => {
    const r = parseAuthorForm(form({ name: "N", status: "published", consent_confirm: "yes", consent_note: "Another note for the record." }), true);
    expect(r.ok && r.value.consentNote).toBeUndefined();
  });

  it("validates links as label | https address", () => {
    const r = parseAuthorForm(form({ name: "N", status: "draft", links: "Site | https://example.com/\nBad | ftp://example.com/" }), false);
    expect(!r.ok && r.errors.links).toMatch(/Line 2/);
    expect(linkText([{ label: "Site", url: "https://example.com/" }])).toBe("Site | https://example.com/");
    expect(splitLinkLine("A | B | https://x.example/")).toEqual({ label: "A | B", url: "https://x.example/" });
  });
});

describe("redirect and canonical path rules", () => {
  it("allows only paths on this site, never private areas", () => {
    expect(checkInternalTarget("/stores/")).toBeNull();
    expect(checkInternalTarget("https://evil.example/")).toMatch(/starts with \//);
    expect(checkInternalTarget("//evil.example/")).toMatch(/starts with \//);
    expect(checkInternalTarget("/stores/?q=1")).toBeTruthy();
    expect(checkInternalTarget("/stores")).toMatch(/End the path/);
    expect(checkInternalTarget("/admin/users/")).toMatch(/private/);
    expect(checkInternalTarget("/api/x/")).toMatch(/private/);
    expect(normalizePath(" /store/a ")).toBe("/store/a/");
  });

  it("starts redirects only on content addresses the proxy serves, never on a listing", () => {
    expect(checkRedirectSource("/store/old-name/")).toBeNull();
    expect(checkRedirectSource("/blog/old-post/")).toBeNull();
    expect(checkRedirectSource("/stores/")).toMatch(/only on store/);
    expect(checkRedirectSource("/blog/")).toMatch(/listing/);
    expect(sourceRecord("/blog/a-post/")).toEqual({ kind: "article", slug: "a-post" });
    expect(sourceRecord("/category/home/kitchen/")).toEqual({ kind: "category", slug: "kitchen", parentSlug: "home" });
    expect(sourceRecord("/store/acme/reviews/")).toEqual({ kind: "store", slug: "acme" });
  });
});

describe("audit-log filters", () => {
  it("accepts only well-formed filters and limits staff without view_all to their own entries", () => {
    const f = parseAuditFilters({ actor: "nope", action: "store.", entity: "store", entity_id: "x1", from: "2026-12-01", to: "bad" });
    expect(f).toEqual({ actor: "", action: "store.", entity: "store", entityId: "x1", from: "2026-12-01", to: "" });
    const own = "a".repeat(24);
    const q = auditFilter({ ...f, actor: "b".repeat(24) }, own);
    expect(String(q.actorId)).toBe(own);
    expect(q.action).toEqual({ $regex: "^store\\." });
    expect(q.createdAt).toHaveProperty("$gte");
  });
});

describe("SEO pages", () => {
  it("covers the static and system pages, each with a generated fallback", () => {
    expect(SEO_PAGE_KEYS).toEqual(["home", "stores", "categories", "deals", "holidays", "student-discounts", "military-discounts", "blog", "research"]);
    for (const k of SEO_PAGE_KEYS) {
      expect(SEO_PAGES[k].path).toMatch(/^\/([a-z-]+\/)?$/);
      expect(generatedSeo(k).title.length).toBeGreaterThan(5);
    }
  });

  it("admin navigation lists the 8E pages behind their permissions", () => {
    const by = Object.fromEntries(ADMIN_SECTIONS.map((s) => [s.href, s.permission]));
    expect(by).toMatchObject({ "/admin/articles/": "content.manage", "/admin/authors/": "content.manage", "/admin/seo/": "seo.manage", "/admin/redirects/": "seo.manage", "/admin/audit-logs/": "audit.view_own", "/admin/settings/": "settings.manage" });
  });
});
