import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { defaultOpenGraph } from "@/config/brand";
import { SITE } from "@/config/site";
import { getCachedArticleList } from "@/features/content/cached";
import { BLOG_PAGE_SIZE } from "@/features/content/public";
import type { ArticleKind } from "@/features/content/limits";
import { contentMetadata } from "@/features/content/seo";
import { parsePageParam } from "@/features/directory/seo";
import { applyPageSeo, getPageSeo } from "@/features/seo/overrides";
import { BLOG_INTRO, BLOG_TITLE, RESEARCH_INTRO, RESEARCH_TITLE } from "@/features/seo/generated";
import { safeErrorMessage } from "@/lib/errors";
import { ArticleListPage } from "@/components/content/article-views";

/**
 * /blog/ and /research/ (MASTER_PROMPT §9, Phase 8E, D-047). Not found until
 * at least one genuine article by a published author exists, so no empty page
 * is ever served. /blog/ lists every article; /research/ only research.
 */
export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PAGES = {
  blog: { kind: null, path: "/blog/", title: BLOG_TITLE, intro: BLOG_INTRO },
  research: { kind: "research" as ArticleKind, path: "/research/", title: RESEARCH_TITLE, intro: RESEARCH_INTRO },
} as const;

async function load(which: keyof typeof PAGES, sp: SearchParams) {
  await connection();
  const page = parsePageParam((await sp).page, 1000);
  if (!page) return null;
  try {
    const data = await getCachedArticleList(PAGES[which].kind, page);
    return data.total && data.items.length ? { ...data, page } : null;
  } catch (err) {
    console.error("[content]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    throw new Error("Articles unavailable");
  }
}

export async function contentListMetadata(which: keyof typeof PAGES, sp: SearchParams): Promise<Metadata> {
  const p = PAGES[which];
  const data = await load(which, sp).catch(() => null);
  if (!data) return { title: "Page not found" };
  const base = contentMetadata({ title: data.page > 1 ? `${p.title} (page ${data.page})` : p.title, description: p.intro, path: data.page > 1 ? `${p.path}?page=${data.page}` : p.path, indexable: SITE.indexable, siteUrl: SITE.url, defaultOpenGraph });
  return data.page > 1 ? base : applyPageSeo(base, await getPageSeo(which));
}

export async function ContentList({ which, searchParams }: { which: keyof typeof PAGES; searchParams: SearchParams }) {
  const p = PAGES[which];
  const data = await load(which, searchParams);
  if (!data) notFound();
  const pages = Math.max(1, Math.ceil(data.total / BLOG_PAGE_SIZE));
  if (data.page > pages) notFound();
  const research = which === "blog" && data.items.some((a) => a.kind === "research");
  return (
    <ArticleListPage
      title={p.title}
      intro={p.intro}
      crumbs={which === "blog" ? [{ label: "Home", href: "/" }, { label: "Articles" }] : [{ label: "Home", href: "/" }, { label: "Articles", href: "/blog/" }, { label: "Research" }]}
      articles={data.items}
      page={data.page}
      pages={pages}
      basePath={p.path}
      aside={
        research ? (
          <p className="mt-3 text-sm">
            <Link href="/research/" className="inline-flex min-h-6 items-center font-medium text-brand-700 underline underline-offset-2">
              Research only
            </Link>
          </p>
        ) : undefined
      }
    />
  );
}
