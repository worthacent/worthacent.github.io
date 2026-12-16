/**
 * Production links for the directory, category and search pages (client-safe).
 * Built from the central route config, so paths follow MASTER_PROMPT §9.
 */
import { routeHref } from "@/config/navigation";
import type { CategoryLinks } from "@/components/directory/category-directory";
import type { CategoryPageLinks } from "@/components/directory/category-page";
import type { SearchLinks } from "@/components/directory/search-results";
import type { StoresDirectoryLinks } from "@/components/directory/stores-directory";
import { pageSuffix } from "./seo";

const categoryHref = (slug: string) => routeHref("category", { slug });
const subcategoryHref = (parentSlug: string, slug: string) => routeHref("subcategory", { slug: parentSlug, subcategory: slug });

/** `?category=x&page=n` in a fixed order, so every view has exactly one URL. */
function directoryQuery(category: string | null, page: number): string {
  const params = [...(category ? [`category=${category}`] : []), ...(page > 1 ? [`page=${page}`] : [])];
  return params.length ? `?${params.join("&")}` : "";
}

export function productionStoresLinks(letter: string | null, category: string | null): StoresDirectoryLinks {
  const base = letter ? routeHref("storesLetter", { letter }) : routeHref("stores");
  return {
    all: routeHref("stores"),
    letter: (bucket) => routeHref("storesLetter", { letter: bucket }),
    page: (page) => `${base}${directoryQuery(category, page)}`,
    category: (slug) => `${base}${directoryQuery(slug, 1)}`,
    categoryPage: categoryHref,
  };
}

export const productionCategoryLinks: CategoryLinks = { category: categoryHref, subcategory: subcategoryHref };

export function productionCategoryPageLinks(slug: string, subSlug: string | null): CategoryPageLinks {
  const base = subSlug ? subcategoryHref(slug, subSlug) : categoryHref(slug);
  return {
    categories: routeHref("categories"),
    category: categoryHref,
    subcategory: subcategoryHref,
    page: (page) => `${base}${pageSuffix(page)}`,
    storesFiltered: (s) => `${routeHref("stores")}${directoryQuery(s, 1)}`,
  };
}

export function productionSearchLinks(query: string): SearchLinks {
  const action = routeHref("search");
  return {
    action,
    page: (page) => `${action}?q=${encodeURIComponent(query)}${page > 1 ? `&page=${page}` : ""}`,
    stores: routeHref("stores"),
    categories: routeHref("categories"),
    category: categoryHref,
    subcategory: subcategoryHref,
  };
}
