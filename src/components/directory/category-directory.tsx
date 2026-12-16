import Link from "next/link";
import { FolderOpen } from "lucide-react";
import type { CategoryDirectoryData } from "@/features/directory/types";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Container } from "@/components/ui/container";
import { EmptyState } from "@/components/ui/states";

export type CategoryLinks = {
  category: (slug: string) => string;
  subcategory: (parentSlug: string, slug: string) => string;
};

const storesLabel = (n: number) => (n === 0 ? "no stores yet" : `${n} ${n === 1 ? "store" : "stores"}`);

/** /categories/ (§16): every published category and subcategory, in admin order, with real store counts. */
export function CategoryDirectory({ data, links }: { data: CategoryDirectoryData; links: CategoryLinks }) {
  return (
    <Container className="py-6 lg:py-8">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Categories" }]} />
      <header className="mt-4">
        <h1 className="text-h1">All categories</h1>
        <p className="mt-2 max-w-3xl text-muted-strong">
          {data.categories.length === 0
            ? "No categories are published yet."
            : `${data.categories.length} ${data.categories.length === 1 ? "category" : "categories"} covering ${data.totalStores} published ${data.totalStores === 1 ? "store" : "stores"}. A store can appear in more than one category.`}
        </p>
      </header>
      {data.categories.length === 0 ? (
        <EmptyState icon={<FolderOpen aria-hidden="true" className="size-6" />} title="No categories yet" description="Categories appear here once they are published." />
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.categories.map((c) => (
            <li key={c.slug} className="flex flex-col rounded-card border border-border bg-white p-4">
              <h2 className="text-h3">
                <Link href={links.category(c.slug)} className="inline-flex min-h-11 items-center text-heading underline-offset-2 hover:text-brand-700 hover:underline">
                  {c.name}
                </Link>
              </h2>
              <p className="text-sm text-muted">{storesLabel(c.storeCount)}</p>
              {c.description ? <p className="mt-2 line-clamp-3 text-sm text-muted-strong">{c.description}</p> : null}
              {c.children.length > 0 ? (
                <ul className="mt-3 flex flex-wrap gap-x-3 border-t border-border pt-2 text-sm" aria-label={`${c.name} subcategories`}>
                  {c.children.map((k) => (
                    <li key={k.slug}>
                      <Link href={links.subcategory(c.slug, k.slug)} className="inline-flex min-h-11 items-center text-brand-700 underline-offset-2 hover:underline">
                        {k.name}
                        <span className="ml-1 text-xs text-muted">({k.storeCount})</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Container>
  );
}
