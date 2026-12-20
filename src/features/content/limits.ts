/**
 * Content management limits and vocabularies (Phase 8E, D-081). Browser-safe:
 * the admin forms and the server validation read the same numbers.
 *
 * Articles and authors are the content of MASTER_PROMPT §8 Section 11 and
 * §23 Content Management (shopping guides, savings tips, coupon research,
 * methodology; authors and analyst profiles of real people only, D-047).
 */
export const ARTICLE_KINDS = ["guide", "research"] as const;
export type ArticleKind = (typeof ARTICLE_KINDS)[number];
export const ARTICLE_KIND_LABELS: Record<ArticleKind, string> = { guide: "Shopping guide", research: "Research" };
export const ARTICLE_KIND_HINTS: Record<ArticleKind, string> = {
  guide: "Shopping guides and savings tips. Listed on /blog/.",
  research: "Coupon research, original statistics from real data, methodology. Listed on /blog/ and /research/.",
};

export const CONTENT_STATUSES = ["draft", "published", "archived"] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];
export const CONTENT_STATUS_LABELS: Record<ContentStatus, string> = { draft: "Draft", published: "Published", archived: "Archived" };

export const ARTICLE_TITLE_MAX = 150;
export const ARTICLE_EXCERPT_MAX = 300;
export const ARTICLE_BODY_MAX = 100_000;
/** A published article needs a real body, not a stub. */
export const ARTICLE_BODY_MIN_PUBLISHED = 300;
export const ARTICLE_MAX_AUTHORS = 5;
export const ARTICLE_MAX_SOURCES = 30;
export const SOURCE_LABEL_MAX = 200;
export const SOURCE_URL_MAX = 500;

export const AUTHOR_NAME_MAX = 100;
export const AUTHOR_TITLE_MAX = 100;
export const AUTHOR_BIO_MAX = 2000;
export const AUTHOR_MAX_LINKS = 5;
export const LINK_LABEL_MAX = 40;
export const CONSENT_NOTE_MIN = 10;
export const CONSENT_NOTE_MAX = 500;

export const SEO_TITLE_MAX = 70;
export const SEO_DESCRIPTION_MAX = 170;

/**
 * Static and system pages whose title, description, canonical, sharing image,
 * indexing and sitemap inclusion the SEO page manages (§23 SEO Management).
 * Records (stores, categories, deals, articles) keep their own SEO fields.
 */
export const SEO_PAGES = {
  home: { path: "/", label: "Homepage" },
  stores: { path: "/stores/", label: "All stores" },
  categories: { path: "/categories/", label: "All categories" },
  deals: { path: "/deals/", label: "Deals" },
  holidays: { path: "/holidays/", label: "Holidays and events" },
  "student-discounts": { path: "/student-discounts/", label: "Student discounts" },
  "military-discounts": { path: "/military-discounts/", label: "Military discounts" },
  blog: { path: "/blog/", label: "Articles (blog)" },
  research: { path: "/research/", label: "Research" },
} as const;
export type SeoPageKey = keyof typeof SEO_PAGES;
export const SEO_PAGE_KEYS = Object.keys(SEO_PAGES) as SeoPageKey[];

/** Lines "Label | https://…" → label and URL. Shared by sources and author links. */
export function splitLinkLine(line: string): { label: string; url: string } {
  const i = line.lastIndexOf("|");
  if (i === -1) return { label: "", url: line.trim() };
  return { label: line.slice(0, i).trim(), url: line.slice(i + 1).trim() };
}
