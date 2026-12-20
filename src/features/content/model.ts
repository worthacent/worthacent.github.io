import "server-only";
import { z } from "zod";
import { INTERNAL_PATH_PATTERN } from "@/features/admin/model";
import { dateSchema, objectIdSchema, slugSchema } from "@/lib/db/model-helpers";
import {
  ARTICLE_BODY_MAX,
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
  SEO_PAGE_KEYS,
  SEO_TITLE_MAX,
  SOURCE_LABEL_MAX,
  SOURCE_URL_MAX,
} from "./limits";

export * from "./limits";

/** https only, a public-looking host, no credentials. The server never fetches it. */
export const httpsUrlSchema = z
  .string()
  .max(SOURCE_URL_MAX)
  .refine((v) => {
    try {
      const u = new URL(v);
      return u.protocol === "https:" && !u.username && !u.password && u.hostname.includes(".") && !/^[\d.]+$/.test(u.hostname) && u.hostname !== "localhost";
    } catch {
      return false;
    }
  }, "must be an https address on a public host");

const linkSchema = z.object({ label: z.string().trim().min(1).max(LINK_LABEL_MAX), url: httpsUrlSchema }).strict();
const sourceSchema = z.object({ label: z.string().trim().min(1).max(SOURCE_LABEL_MAX), url: httpsUrlSchema }).strict();

/** An author or analyst profile: a real person who agreed to it (D-047). */
export const authorDocSchema = z
  .object({
    _id: objectIdSchema,
    slug: slugSchema,
    name: z.string().trim().min(1).max(AUTHOR_NAME_MAX),
    jobTitle: z.string().trim().min(1).max(AUTHOR_TITLE_MAX).optional(),
    bio: z.string().trim().max(AUTHOR_BIO_MAX),
    photoMediaId: objectIdSchema.optional(),
    links: z.array(linkSchema).max(AUTHOR_MAX_LINKS),
    status: z.enum(CONTENT_STATUSES),
    /** Who recorded the person's consent, when, and how it was given. Required to publish. */
    consent: z.object({ confirmedBy: objectIdSchema, confirmedAt: dateSchema, note: z.string().trim().min(CONSENT_NOTE_MIN).max(CONSENT_NOTE_MAX) }).strict().optional(),
    createdBy: objectIdSchema,
    createdAt: dateSchema,
    updatedAt: dateSchema,
  })
  .strict()
  .refine((a) => a.status !== "published" || Boolean(a.consent), { message: "a published author needs recorded consent", path: ["consent"] });
export type AuthorDoc = z.infer<typeof authorDocSchema>;

export const articleSeoSchema = z
  .object({ title: z.string().max(SEO_TITLE_MAX).optional(), description: z.string().max(SEO_DESCRIPTION_MAX).optional(), noindex: z.literal(true).optional() })
  .strict();

/** A shopping guide or research article. The body is Markdown, rendered without raw HTML. */
export const articleDocSchema = z
  .object({
    _id: objectIdSchema,
    slug: slugSchema,
    kind: z.enum(ARTICLE_KINDS),
    title: z.string().trim().min(1).max(ARTICLE_TITLE_MAX),
    excerpt: z.string().trim().max(ARTICLE_EXCERPT_MAX),
    body: z.string().max(ARTICLE_BODY_MAX),
    authorIds: z.array(objectIdSchema).max(ARTICLE_MAX_AUTHORS),
    featuredMediaId: objectIdSchema.optional(),
    featured: z.boolean(),
    status: z.enum(CONTENT_STATUSES),
    publishedAt: dateSchema.optional(),
    /** When the title, summary, body or sources last changed (shown as "Updated"). */
    contentUpdatedAt: dateSchema,
    sources: z.array(sourceSchema).max(ARTICLE_MAX_SOURCES),
    seo: articleSeoSchema.optional(),
    createdBy: objectIdSchema,
    createdAt: dateSchema,
    updatedAt: dateSchema,
  })
  .strict()
  .refine((a) => a.status !== "published" || (a.authorIds.length > 0 && Boolean(a.publishedAt) && a.excerpt.length > 0), {
    message: "a published article needs an author, a summary and a publication date",
    path: ["status"],
  });
export type ArticleDoc = z.infer<typeof articleDocSchema>;

/** SEO settings of one static or system page (§23 SEO Management). `_id` is the page key. */
export const seoMetadataDocSchema = z
  .object({
    _id: z.enum(SEO_PAGE_KEYS as [string, ...string[]]),
    title: z.string().trim().min(1).max(SEO_TITLE_MAX).optional(),
    description: z.string().trim().min(1).max(SEO_DESCRIPTION_MAX).optional(),
    /** Internal path on this site; the site's own origin is added at launch. */
    canonicalPath: z.string().max(300).regex(INTERNAL_PATH_PATTERN).optional(),
    socialImageMediaId: objectIdSchema.optional(),
    noindex: z.boolean(),
    /** Read by the Phase 10 sitemaps. */
    sitemap: z.boolean(),
    updatedBy: objectIdSchema,
    createdAt: dateSchema,
    updatedAt: dateSchema,
  })
  .strict();
export type SeoMetadataDoc = z.infer<typeof seoMetadataDocSchema>;
