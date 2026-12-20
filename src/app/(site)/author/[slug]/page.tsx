import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { defaultOpenGraph } from "@/config/brand";
import { SITE } from "@/config/site";
import { getCachedAuthor } from "@/features/content/cached";
import { BLOG_PAGE_SIZE } from "@/features/content/public";
import { clip, contentMetadata } from "@/features/content/seo";
import { parsePageParam } from "@/features/directory/seo";
import { isValidSlug } from "@/lib/text";
import { safeErrorMessage } from "@/lib/errors";
import { AuthorPage } from "@/components/content/article-views";
import { DirectoryLoading } from "@/components/directory/directory-loading";

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const author = cache(async function author(slug: string, page: number | null) {
  await connection();
  if (!isValidSlug(slug) || !page) return null;
  try {
    return await getCachedAuthor(slug, page);
  } catch (err) {
    console.error("[content]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    throw new Error("Author unavailable");
  }
});

export async function generateMetadata({ params, searchParams }: { params: Params; searchParams: SearchParams }): Promise<Metadata> {
  const page = parsePageParam((await searchParams).page, 1000);
  const data = await author((await params).slug, page).catch(() => null);
  if (!data) return { title: "Page not found" };
  const a = data.author;
  return contentMetadata({
    title: `${a.name}${a.jobTitle ? `, ${a.jobTitle}` : ""}`,
    description: a.bio ? clip(a.bio) : `Articles by ${a.name} on WorthACent.`,
    path: page && page > 1 ? `/author/${a.slug}/?page=${page}` : `/author/${a.slug}/`,
    indexable: SITE.indexable,
    siteUrl: SITE.url,
    type: "profile",
    defaultOpenGraph,
  });
}

/** /author/{slug}/ (MASTER_PROMPT §9, Phase 8E): a published author with at least one public article. */
export default function AuthorRoute({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<DirectoryLoading label="Loading author" />}>
      <AuthorContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function AuthorContent({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const page = parsePageParam((await searchParams).page, 1000);
  const data = await author((await params).slug, page);
  if (!data || !page) notFound();
  const pages = Math.max(1, Math.ceil(data.total / BLOG_PAGE_SIZE));
  if (!data.articles.length || page > pages) notFound();
  return <AuthorPage author={data.author} articles={data.articles} page={page} pages={pages} />;
}
