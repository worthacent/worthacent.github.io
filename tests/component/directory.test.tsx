import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CategoryDirectory } from "@/components/directory/category-directory";
import { CategoryPage } from "@/components/directory/category-page";
import { SearchResults } from "@/components/directory/search-results";
import { StoresDirectory } from "@/components/directory/stores-directory";
import { DirectoryStoreCard } from "@/components/directory/directory-store-card";
import {
  productionCategoryLinks,
  productionCategoryPageLinks,
  productionSearchLinks,
  productionStoresLinks,
} from "@/features/directory/links";
import {
  sampleCategoryDirectory,
  sampleCategoryPage,
  sampleSearch,
  sampleStoresDirectory,
} from "@/app/dev/directory/_preview/fixtures";

const now = new Date("2026-12-15T12:00:00Z");
const NAV = {};

describe("All Stores directory", () => {
  it("renders the A–Z nav: letters with stores are links, empty letters are not, the current one is marked", () => {
    render(<StoresDirectory data={sampleStoresDirectory(now, "b", 1, false)} nav={NAV} links={productionStoresLinks("b", null)} />);
    const nav = screen.getByRole("navigation", { name: "Stores by letter" });
    expect(within(nav).getByRole("link", { name: "Stores starting with A" }).getAttribute("href")).toBe("/stores/a/");
    expect(within(nav).getByRole("link", { name: "Stores starting with # (a number)" }).getAttribute("href")).toBe("/stores/0-9/");
    expect(within(nav).getByRole("link", { name: "Stores starting with B" }).getAttribute("aria-current")).toBe("page");
    expect(within(nav).queryByRole("link", { name: "Stores starting with Q" })).toBeNull();
    expect(within(nav).getByRole("img", { name: "Stores starting with Q: none yet" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Stores starting with B");
    expect(screen.getByRole("navigation", { name: "Breadcrumb" }).textContent).toContain("Stores");
  });

  it("paginates with one URL per page and links every card to its store page", () => {
    const { container } = render(<StoresDirectory data={sampleStoresDirectory(now, null, 1, false)} nav={NAV} links={productionStoresLinks(null, null)} />);
    expect(screen.getByText("Showing 1–48 of 60")).toBeTruthy();
    const pager = screen.getByRole("navigation", { name: "Pagination" });
    expect(within(pager).getByRole("link", { name: /Next/ }).getAttribute("href")).toBe("/stores/?page=2");
    expect(within(pager).getByRole("link", { name: /^Page\s*1$/ }).getAttribute("href")).toBe("/stores/");
    const storeLinks = [...container.querySelectorAll("a[href^='/store/']")];
    expect(storeLinks).toHaveLength(48);
    // Category filters are nofollow and keep one parameter order.
    const filter = screen.getByRole("navigation", { name: "Filter stores by category" });
    const apparel = within(filter).getByRole("link", { name: /Sample Apparel/ });
    expect(apparel.getAttribute("href")).toBe("/stores/?category=sample-apparel");
    expect(apparel.getAttribute("rel")).toBe("nofollow");
  });

  it("keeps the category filter on letter and page links", () => {
    const links = productionStoresLinks("a", "beauty");
    expect(links.page(3)).toBe("/stores/a/?category=beauty&page=3");
    expect(links.page(1)).toBe("/stores/a/?category=beauty");
    expect(links.category(null)).toBe("/stores/a/");
  });

  it("shows an honest empty state", () => {
    render(<StoresDirectory data={sampleStoresDirectory(now, null, 1, true)} nav={NAV} links={productionStoresLinks(null, null)} />);
    expect(screen.getByText("No published stores match this view yet.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "No stores here yet" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Pagination" })).toBeNull();
  });
});

describe("store card", () => {
  it("states 'No active codes right now' instead of a zero and never shows a best offer without verification", () => {
    render(<DirectoryStoreCard store={{ id: "1", name: "Nike", slug: "nike", domain: "nike.com", activeCoupons: 0, verifiedCoupons: 0, featured: false }} nav={NAV} />);
    expect(screen.getByText("No active codes right now")).toBeTruthy();
    expect(screen.queryByText(/Best verified/)).toBeNull();
    expect(screen.getByRole("link").getAttribute("href")).toBe("/store/nike/");
  });
});

describe("categories", () => {
  it("lists categories and subcategories with their real store counts", () => {
    render(<CategoryDirectory data={sampleCategoryDirectory(false)} links={productionCategoryLinks} />);
    expect(screen.getByRole("link", { name: "Sample Apparel" }).getAttribute("href")).toBe("/category/sample-apparel/");
    expect(screen.getByRole("link", { name: /Sample Shoes/ }).getAttribute("href")).toBe("/category/sample-apparel/sample-shoes/");
    expect(screen.getByText("no stores yet")).toBeTruthy();
  });

  it("a subcategory page has the full breadcrumb trail and marks the current subcategory", () => {
    render(<CategoryPage data={sampleCategoryPage(now, 1, true, false)} nav={NAV} links={productionCategoryPageLinks("sample-apparel", "sample-shoes")} />);
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect([...crumbs.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["/", "/categories/", "/category/sample-apparel/"]);
    expect(screen.getByRole("link", { name: /Sample Shoes/ }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Sample Shoes coupons & promo codes");
  });

  it("hides the coupon and deal sections when there is nothing real to show", () => {
    render(<CategoryPage data={sampleCategoryPage(now, 1, false, true)} nav={NAV} links={productionCategoryPageLinks("sample-apparel", null)} />);
    expect(screen.queryByRole("heading", { name: /Verified .* coupons/ })).toBeNull();
    expect(screen.queryByRole("heading", { name: /deals$/ })).toBeNull();
    expect(screen.getByRole("heading", { name: "No stores here yet" })).toBeTruthy();
  });

  it("never renders a coupon code", () => {
    render(<CategoryPage data={sampleCategoryPage(now, 1, false, false)} nav={NAV} links={productionCategoryPageLinks("sample-apparel", null)} />);
    expect(screen.getByRole("heading", { name: "Verified Sample Apparel coupons" })).toBeTruthy();
    expect(document.body.innerHTML).not.toMatch(/data-code|SAMPLE\d+/);
  });
});

describe("search results", () => {
  it("shows results with a GET form that keeps the query", () => {
    render(<SearchResults data={sampleSearch(now, "sample", 1)} rawQuery="sample" nav={NAV} links={productionSearchLinks("sample")} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Results for “sample”");
    const form = screen.getByRole("search");
    expect(form.getAttribute("action")).toBe("/search/");
    expect(form.getAttribute("method")).toBe("get");
    expect((screen.getByRole("searchbox") as HTMLInputElement).defaultValue).toBe("sample");
    expect(screen.getByRole("status").textContent).toBe("60 stores and 1 category found.");
    expect(within(screen.getByRole("navigation", { name: "Pagination" })).getByRole("link", { name: /Next/ }).getAttribute("href")).toBe("/search/?q=sample&page=2");
  });

  it("says plainly when nothing matches, without padded results", () => {
    render(<SearchResults data={sampleSearch(now, "zzzz", 1)} rawQuery="zzzz" nav={NAV} links={productionSearchLinks("zzzz")} />);
    expect(screen.getByRole("heading", { name: "We couldn't find a match for “zzzz”" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "All stores A–Z" }).getAttribute("href")).toBe("/stores/");
    expect(screen.queryByRole("heading", { name: "Stores" })).toBeNull();
  });

  it("invites a search when the query is empty, and shows a notice instead of results", () => {
    const { rerender } = render(<SearchResults data={sampleSearch(now, "", 1)} rawQuery="" nav={NAV} links={productionSearchLinks("")} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Search stores");
    expect(screen.getByRole("heading", { name: "What are you shopping for?" })).toBeTruthy();
    rerender(<SearchResults data={{ ...sampleSearch(now, "", 1), query: "x" }} rawQuery="x" nav={NAV} links={productionSearchLinks("x")} notice={<p>Too many searches</p>} />);
    expect(screen.getByText("Too many searches")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("escapes the query safely in links", () => {
    expect(productionSearchLinks("a&b <c>").page(2)).toBe("/search/?q=a%26b%20%3Cc%3E&page=2");
  });
});
