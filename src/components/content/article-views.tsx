import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ARTICLE_KIND_LABELS } from "@/features/content/limits";
import { Markdown } from "@/features/content/markdown";
import type { PublicArticle, PublicArticleCard, PublicAuthor } from "@/features/content/public";
import { formatDate } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Container } from "@/components/ui/container";
import { Pagination } from "@/components/ui/pagination";
import { Prose } from "@/components/ui/prose";

/** Public content pages (Phase 8E, D-081). Real articles by real, consenting authors only (D-047). */

const sameDay = (a: string, b: string) => formatDate(new Date(a)) === formatDate(new Date(b));

function Byline({ authors }: { authors: { slug: string; name: string }[] }) {
  return (
    <>
      By{" "}
      {authors.map((a, i) => (
        <span key={a.slug}>
          {i > 0 ? (i === authors.length - 1 ? " and " : ", ") : ""}
          <Link href={`/author/${a.slug}/`} className="font-medium text-brand-700 underline-offset-2 hover:underline">
            {a.name}
          </Link>
        </span>
      ))}
    </>
  );
}

export function ArticleCard({ article }: { article: PublicArticleCard }) {
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-card border border-border bg-white">
      {article.image ? (
        <Image src={article.image.src} alt={article.image.alt} width={article.image.width} height={article.image.height} unoptimized sizes="(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw" className="aspect-[2/1] w-full object-cover" />
      ) : null}
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <Badge tone={article.kind === "research" ? "info" : "brand"} className="self-start">
          {ARTICLE_KIND_LABELS[article.kind]}
        </Badge>
        <h2 className="mt-3 text-h3 text-heading">
          <Link href={`/blog/${article.slug}/`} className="hover:text-brand-700 hover:underline">
            {article.title}
          </Link>
        </h2>
        <p className="mt-1 text-sm text-muted-strong">{article.excerpt}</p>
        <p className="mt-auto pt-3 text-xs text-muted">
          <time dateTime={article.publishedAt}>{formatDate(new Date(article.publishedAt))}</time> · {article.authors.map((a) => a.name).join(", ")}
        </p>
      </div>
    </article>
  );
}

export function ArticleListPage({
  title,
  intro,
  crumbs,
  articles,
  page,
  pages,
  basePath,
  aside,
}: {
  title: string;
  intro: string;
  crumbs: { label: string; href?: string }[];
  articles: PublicArticleCard[];
  page: number;
  pages: number;
  basePath: string;
  aside?: ReactNode;
}) {
  return (
    <Container className="py-8 sm:py-10">
      <Breadcrumbs items={crumbs} />
      <h1 className="mt-3 text-h1 text-heading">{title}</h1>
      <p className="mt-2 max-w-3xl text-base text-muted-strong">{intro}</p>
      {aside}
      <ul className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {articles.map((a) => (
          <li key={a.id}>
            <ArticleCard article={a} />
          </li>
        ))}
      </ul>
      <div className="mt-8">
        <Pagination current={page} total={pages} hrefFor={(p) => (p === 1 ? basePath : `${basePath}?page=${p}`)} />
      </div>
    </Container>
  );
}

export function AuthorBox({ author }: { author: PublicAuthor }) {
  return (
    <section aria-labelledby={`author-${author.slug}`} className="flex gap-4 rounded-card border border-border bg-white p-4">
      {author.photo ? <Image src={author.photo.src} alt={author.photo.alt} width={64} height={64} unoptimized className="size-16 shrink-0 rounded-full object-cover" /> : null}
      <div className="min-w-0">
        <h2 id={`author-${author.slug}`} className="text-base font-semibold text-heading">
          <Link href={`/author/${author.slug}/`} className="inline-flex min-h-6 items-center hover:text-brand-700 hover:underline">
            {author.name}
          </Link>
        </h2>
        {author.jobTitle ? <p className="text-sm text-muted-strong">{author.jobTitle}</p> : null}
        {author.bio ? <p className="mt-1 text-sm whitespace-pre-line text-body">{author.bio}</p> : null}
      </div>
    </section>
  );
}

export function ArticlePage({ article }: { article: PublicArticle }) {
  const updated = !sameDay(article.publishedAt, article.contentUpdatedAt) && Date.parse(article.contentUpdatedAt) > Date.parse(article.publishedAt);
  return (
    <Container className="py-8 sm:py-10">
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "Articles", href: "/blog/" },
          ...(article.kind === "research" ? [{ label: "Research", href: "/research/" }] : []),
          { label: article.title },
        ]}
      />
      <article className="mt-3">
        <header className="max-w-[70ch]">
          <Badge tone={article.kind === "research" ? "info" : "brand"}>{ARTICLE_KIND_LABELS[article.kind]}</Badge>
          <h1 className="mt-3 text-h1 text-heading">{article.title}</h1>
          <p className="mt-2 text-lg text-muted-strong">{article.excerpt}</p>
          <p className="mt-3 text-sm text-muted-strong">
            <Byline authors={article.authors} /> · Published <time dateTime={article.publishedAt}>{formatDate(new Date(article.publishedAt))}</time>
            {updated ? (
              <>
                {" "}
                · Updated <time dateTime={article.contentUpdatedAt}>{formatDate(new Date(article.contentUpdatedAt))}</time>
              </>
            ) : null}
          </p>
        </header>
        {article.image ? (
          <Image src={article.image.src} alt={article.image.alt} width={article.image.width} height={article.image.height} unoptimized priority sizes="(min-width: 1024px) 70ch, 100vw" className="mt-6 h-auto w-full max-w-[70ch] rounded-card" />
        ) : null}
        <Prose className="mt-6 [&_blockquote]:mt-4 [&_blockquote]:border-l-4 [&_blockquote]:border-border [&_blockquote]:pl-4 [&_blockquote]:text-muted-strong [&_code]:rounded [&_code]:bg-bg-alt [&_code]:px-1 [&_h4]:mt-5 [&_h4]:font-semibold [&_hr]:my-8 [&_hr]:border-border [&_pre]:mt-4 [&_pre]:overflow-x-auto [&_pre]:rounded-card [&_pre]:bg-bg-alt [&_pre]:p-4">
          <Markdown source={article.body} />
        </Prose>
        {article.sources.length ? (
          <section aria-labelledby="sources" className="mt-10 max-w-[70ch]">
            <h2 id="sources" className="text-h3 text-heading">
              Sources
            </h2>
            <ol className="mt-3 list-decimal pl-6 text-sm">
              {article.sources.map((s) => (
                <li key={s.url} className="mt-1 break-words">
                  <a href={s.url} rel="nofollow noopener noreferrer" className="inline-flex min-h-6 items-center text-brand-700 underline underline-offset-2">
                    {s.label}
                  </a>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
        <div className="mt-10 flex max-w-[70ch] flex-col gap-3">
          {article.authorsFull.map((a) => (
            <AuthorBox key={a.id} author={a} />
          ))}
        </div>
      </article>
    </Container>
  );
}

export function AuthorPage({ author, articles, page, pages }: { author: PublicAuthor; articles: PublicArticleCard[]; page: number; pages: number }) {
  return (
    <Container className="py-8 sm:py-10">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Articles", href: "/blog/" }, { label: author.name }]} />
      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-start">
        {author.photo ? <Image src={author.photo.src} alt={author.photo.alt} width={120} height={120} unoptimized priority className="size-28 rounded-full object-cover" /> : null}
        <div className="min-w-0 max-w-[70ch]">
          <h1 className="text-h1 text-heading">{author.name}</h1>
          {author.jobTitle ? <p className="mt-1 text-lg text-muted-strong">{author.jobTitle}</p> : null}
          {author.bio ? <p className="mt-3 whitespace-pre-line text-body">{author.bio}</p> : null}
          {author.links.length ? (
            <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {author.links.map((l) => (
                <li key={l.url}>
                  <a href={l.url} rel="me nofollow noopener noreferrer" className="inline-flex min-h-6 items-center text-brand-700 underline underline-offset-2">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
      <h2 className="mt-10 text-h2 text-heading">Articles by {author.name}</h2>
      <ul className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {articles.map((a) => (
          <li key={a.id}>
            <ArticleCard article={a} />
          </li>
        ))}
      </ul>
      <div className="mt-8">
        <Pagination current={page} total={pages} hrefFor={(p) => (p === 1 ? `/author/${author.slug}/` : `/author/${author.slug}/?page=${p}`)} />
      </div>
    </Container>
  );
}
