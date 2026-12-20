import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { defaultOpenGraph } from "@/config/brand";
import { SITE } from "@/config/site";
import { getCachedArticle } from "@/features/content/cached";
import { articleJsonLd, clip, contentMetadata } from "@/features/content/seo";
import { breadcrumbJsonLd } from "@/features/directory/seo";
import { jsonLdString } from "@/features/home/jsonld";
import { isValidSlug } from "@/lib/text";
import { safeErrorMessage } from "@/lib/errors";
import { ArticlePage } from "@/components/content/article-views";
import { DirectoryLoading } from "@/components/directory/directory-loading";

type Params = Promise<{ slug: string }>;

const article = cache(async function article(slug: string) {
  await connection();
  if (!isValidSlug(slug)) return null;
  try {
    return await getCachedArticle(slug);
  } catch (err) {
    console.error("[content]", safeErrorMessage(err, [process.env.MONGODB_URI]));
    throw new Error("Article unavailable");
  }
});

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const a = await article((await params).slug).catch(() => null);
  if (!a) return { title: "Page not found" };
  return contentMetadata({
    title: a.seo?.title || a.title,
    description: a.seo?.description || clip(a.excerpt),
    path: `/blog/${a.slug}/`,
    noindex: a.seo?.noindex,
    indexable: SITE.indexable,
    siteUrl: SITE.url,
    type: "article",
    ...(a.image ? { image: { url: a.image.src, width: a.image.width, height: a.image.height, alt: a.image.alt } } : {}),
    defaultOpenGraph,
  });
}

/** /blog/{slug}/ (MASTER_PROMPT §9, Phase 8E): a published article by published authors only. */
export default function ArticleRoute({ params }: { params: Params }) {
  return (
    <Suspense fallback={<DirectoryLoading label="Loading article" />}>
      <ArticleContent params={params} />
    </Suspense>
  );
}

async function ArticleContent({ params }: { params: Params }) {
  const a = await article((await params).slug);
  if (!a) notFound();
  const jsonLd =
    SITE.indexable && SITE.url
      ? [
          articleJsonLd(a, SITE.url),
          breadcrumbJsonLd(
            [
              { name: "Home", path: "/" },
              { name: "Articles", path: "/blog/" },
              { name: a.title, path: `/blog/${a.slug}/` },
            ],
            SITE.url,
          ),
        ]
      : [];
  return (
    <>
      {jsonLd.map((d) => (
        // JSON-LD must be inline. jsonLdString() escapes "<", so the content cannot close the script element.
        // eslint-disable-next-line @eslint-react/dom-no-dangerously-set-innerhtml
        <script key={(d as { "@type": string })["@type"]} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(d) }} />
      ))}
      <ArticlePage article={a} />
    </>
  );
}
