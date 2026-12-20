import "server-only";
import {
  ARTICLE_BODY_MAX,
  ARTICLE_BODY_MIN_PUBLISHED,
  ARTICLE_EXCERPT_MAX,
  ARTICLE_KINDS,
  ARTICLE_MAX_AUTHORS,
  ARTICLE_MAX_SOURCES,
  ARTICLE_TITLE_MAX,
  AUTHOR_BIO_MAX,
  AUTHOR_MAX_LINKS,
  AUTHOR_NAME_MAX,
  AUTHOR_TITLE_MAX,
  CONSENT_NOTE_MAX,
  CONSENT_NOTE_MIN,
  CONTENT_STATUSES,
  LINK_LABEL_MAX,
  SEO_DESCRIPTION_MAX,
  SEO_TITLE_MAX,
  SOURCE_LABEL_MAX,
  httpsUrlSchema,
  splitLinkLine,
  type ArticleKind,
  type ContentStatus,
} from "@/features/content/model";
import { markdownText } from "@/features/content/markdown";
import { isValidSlug, slugify } from "@/lib/text";

/**
 * Article and author form parsing (Phase 8E, D-081). Pure functions over
 * FormData, so the rules are unit-tested without a database. The repository
 * adds the rules that need one (published authors, unique slugs, versions).
 */

export type Parsed<T> = { ok: true; value: T } | { ok: false; errors: Record<string, string> };

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" ? v : "";
};
const oneLine = (v: string) => v.trim().replace(/\s+/g, " ");
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

function slugField(fd: FormData, from: string, errors: Record<string, string>): string {
  const raw = str(fd, "slug").trim().toLowerCase();
  const slug = raw || slugify(from).slice(0, 100).replace(/-+$/, "");
  if (!slug || slug.length > 100 || !isValidSlug(slug)) errors.slug = "Use lowercase letters, numbers and single hyphens (up to 100 characters).";
  return slug;
}

/** "Label | https://…" lines → links. Errors name the line. */
function linkLines(raw: string, max: number, labelMax: number, field: string, noun: string, errors: Record<string, string>): { label: string; url: string }[] {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length > max) {
    errors[field] = `Add at most ${max} ${noun}s.`;
    return [];
  }
  const out: { label: string; url: string }[] = [];
  for (const [i, line] of lines.entries()) {
    const { label, url } = splitLinkLine(line);
    if (!label || label.length > labelMax) {
      errors[field] = `Line ${i + 1}: write a label (up to ${labelMax} characters), a "|" and then the address.`;
      break;
    }
    if (!httpsUrlSchema.safeParse(url).success) {
      errors[field] = `Line ${i + 1}: the address must start with https:// and point to a public website.`;
      break;
    }
    out.push({ label: oneLine(label), url });
  }
  return out;
}

export type ArticleForm = {
  kind: ArticleKind;
  title: string;
  slug: string;
  excerpt: string;
  body: string;
  authorIds: string[];
  featured: boolean;
  status: ContentStatus;
  sources: { label: string; url: string }[];
  seo: { title?: string; description?: string; noindex?: true };
};

export function parseArticleForm(fd: FormData): Parsed<ArticleForm> {
  const errors: Record<string, string> = {};
  const kind = str(fd, "kind");
  if (!(ARTICLE_KINDS as readonly string[]).includes(kind)) errors.kind = "Choose the type of article.";
  const title = oneLine(str(fd, "title"));
  if (!title || title.length > ARTICLE_TITLE_MAX) errors.title = `Enter a title (up to ${ARTICLE_TITLE_MAX} characters).`;
  const slug = slugField(fd, title, errors);
  const excerpt = oneLine(str(fd, "excerpt"));
  if (excerpt.length > ARTICLE_EXCERPT_MAX) errors.excerpt = `Use at most ${ARTICLE_EXCERPT_MAX} characters.`;
  const body = str(fd, "body").replace(/\r\n?/g, "\n").trimEnd();
  if (body.length > ARTICLE_BODY_MAX) errors.body = `The article is too long (at most ${ARTICLE_BODY_MAX.toLocaleString("en-US")} characters).`;
  if (CONTROL.test(title + excerpt + body)) errors.body = "The text contains control characters. Paste it as plain text.";
  const status = str(fd, "status");
  if (!(CONTENT_STATUSES as readonly string[]).includes(status)) errors.status = "Choose a status.";
  if (status === "published" && markdownText(body).length < ARTICLE_BODY_MIN_PUBLISHED) {
    errors.body = `Write the article before publishing it (at least ${ARTICLE_BODY_MIN_PUBLISHED} characters of text).`;
  }
  const authorIds = [...new Set(fd.getAll("author_ids").map(String).filter((v) => /^[a-f0-9]{24}$/.test(v)))];
  if (authorIds.length > ARTICLE_MAX_AUTHORS) errors.author_ids = `Choose at most ${ARTICLE_MAX_AUTHORS} authors.`;
  const sources = linkLines(str(fd, "sources"), ARTICLE_MAX_SOURCES, SOURCE_LABEL_MAX, "sources", "source", errors);
  const seoTitle = oneLine(str(fd, "seo_title"));
  const seoDescription = oneLine(str(fd, "seo_description"));
  if (seoTitle.length > SEO_TITLE_MAX) errors.seo_title = `Use at most ${SEO_TITLE_MAX} characters.`;
  if (seoDescription.length > SEO_DESCRIPTION_MAX) errors.seo_description = `Use at most ${SEO_DESCRIPTION_MAX} characters.`;
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      kind: kind as ArticleKind,
      title,
      slug,
      excerpt,
      body,
      authorIds,
      featured: str(fd, "featured") === "true",
      status: status as ContentStatus,
      sources,
      seo: { ...(seoTitle ? { title: seoTitle } : {}), ...(seoDescription ? { description: seoDescription } : {}), ...(str(fd, "seo_noindex") === "true" ? { noindex: true as const } : {}) },
    },
  };
}

export type AuthorForm = {
  name: string;
  slug: string;
  jobTitle?: string;
  bio: string;
  links: { label: string; url: string }[];
  status: ContentStatus;
  /** Present when consent is recorded in this save. */
  consentNote?: string;
};

export function parseAuthorForm(fd: FormData, consentRecorded: boolean): Parsed<AuthorForm> {
  const errors: Record<string, string> = {};
  const name = oneLine(str(fd, "name"));
  if (!name || name.length > AUTHOR_NAME_MAX) errors.name = `Enter the person's name (up to ${AUTHOR_NAME_MAX} characters).`;
  const slug = slugField(fd, name, errors);
  const jobTitle = oneLine(str(fd, "job_title"));
  if (jobTitle.length > AUTHOR_TITLE_MAX) errors.job_title = `Use at most ${AUTHOR_TITLE_MAX} characters.`;
  const bio = str(fd, "bio").replace(/\r\n?/g, "\n").trim();
  if (bio.length > AUTHOR_BIO_MAX) errors.bio = `Use at most ${AUTHOR_BIO_MAX} characters.`;
  if (CONTROL.test(name + jobTitle + bio)) errors.bio = "The text contains control characters. Paste it as plain text.";
  const links = linkLines(str(fd, "links"), AUTHOR_MAX_LINKS, LINK_LABEL_MAX, "links", "link", errors);
  const status = str(fd, "status");
  if (!(CONTENT_STATUSES as readonly string[]).includes(status)) errors.status = "Choose a status.";
  let consentNote: string | undefined;
  if (!consentRecorded && str(fd, "consent_confirm") === "yes") {
    consentNote = oneLine(str(fd, "consent_note"));
    if (consentNote.length < CONSENT_NOTE_MIN || consentNote.length > CONSENT_NOTE_MAX) {
      errors.consent_note = `Say how and when the person agreed, and where that is kept (${CONSENT_NOTE_MIN} to ${CONSENT_NOTE_MAX} characters).`;
    }
  } else if (!consentRecorded && oneLine(str(fd, "consent_note"))) {
    errors.consent_confirm = "Tick the box to record the consent you described, or clear the note.";
  }
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { name, slug, ...(jobTitle ? { jobTitle } : {}), bio, links, status: status as ContentStatus, ...(consentNote ? { consentNote } : {}) } };
}

/** Lines for the sources and links textareas. */
export const linkText = (links: { label: string; url: string }[]) => links.map((l) => `${l.label} | ${l.url}`).join("\n");
