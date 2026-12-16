import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DealsDirectory } from "@/components/deals/deals-directory";
import { DealPage } from "@/components/deals/deal-page";
import { AudiencePage, HolidayDirectory, HolidayPage } from "@/components/deals/holidays";
import { DEFAULT_DEAL_FILTERS, type DealFilters } from "@/features/deal-pages/filters";
import { productionDealPageLinks, productionDealsLinks, productionHolidayLinks } from "@/features/deal-pages/links";
import {
  sampleAudiencePage,
  sampleDealPage,
  sampleDealsDirectory,
  sampleHolidayDirectory,
  sampleHolidayPage,
} from "@/app/dev/deals/_preview/fixtures";

const now = new Date("2026-12-16T12:00:00Z");
const NAV = {};
const f = (change: Partial<DealFilters> = {}): DealFilters => ({ ...DEFAULT_DEAL_FILTERS, ...change });

describe("deals directory", () => {
  it("shows today's hottest and the latest deals, every card linking to its deal page", () => {
    render(<DealsDirectory data={sampleDealsDirectory(now, f(), false)!} nav={NAV} links={productionDealsLinks} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Today's deals");
    expect(screen.getByRole("heading", { name: /Today.s hottest deals/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Latest shopping deals" })).toBeTruthy();
    expect(screen.getByText("Showing 1–24 of 60")).toBeTruthy();
    for (const a of screen.getAllByRole("link", { name: /^Get deal:/ })) expect(a.getAttribute("href")).toMatch(/^\/deal\/sample-deal-\d+\/$/);
    const pager = screen.getByRole("navigation", { name: "Pagination" });
    expect(within(pager).getByRole("link", { name: /^Page\s*2$/ }).getAttribute("href")).toBe("/deals/?page=2");
  });

  it("every filter and sort is a plain nofollow link with one URL per view, and resets to page 1", () => {
    render(<DealsDirectory data={sampleDealsDirectory(now, f({ page: 2 }), false)!} nav={NAV} links={productionDealsLinks} />);
    const price = screen.getByRole("navigation", { name: "Filter deals by price" });
    const under25 = within(price).getByRole("link", { name: "Under $25" });
    expect(under25.getAttribute("href")).toBe("/deals/?price=under-25");
    expect(under25.getAttribute("rel")).toBe("nofollow");
    const sort = screen.getByRole("navigation", { name: "Sort deals" });
    expect(within(sort).getByRole("link", { name: "Newest" }).getAttribute("aria-current")).toBe("true");
    expect(within(sort).getByRole("link", { name: "Biggest discount" }).getAttribute("href")).toBe("/deals/?sort=discount");
    // Hottest deals appear on page 1 without filters only.
    expect(screen.queryByRole("heading", { name: /hottest/ })).toBeNull();
  });

  it("shows applied filters with remove links and an honest empty state", () => {
    render(<DealsDirectory data={sampleDealsDirectory(now, f({ category: "sample-beauty", discount: 75 }), false)!} nav={NAV} links={productionDealsLinks} />);
    const applied = screen.getByRole("list", { name: "Applied filters" });
    expect(within(applied).getByRole("link", { name: "Remove filter Category: Sample Beauty" }).getAttribute("href")).toBe("/deals/?discount=75");
    expect(within(applied).getByRole("link", { name: "Clear all" }).getAttribute("href")).toBe("/deals/");
    expect(screen.getByRole("heading", { name: "No deals match these filters" })).toBeTruthy();
  });

  it("with no live deals, says so without padding", () => {
    render(<DealsDirectory data={sampleDealsDirectory(now, f(), true)!} nav={NAV} links={productionDealsLinks} />);
    expect(screen.getByRole("heading", { name: "No live deals yet" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Filter deals by store" })).toBeNull();
    expect(screen.queryAllByRole("article")).toHaveLength(0);
  });
});

describe("deal page", () => {
  it("a live deal: prices as listed, Get Deal to the merchant click-out, Show Code through the reveal", () => {
    const data = sampleDealPage(now, false);
    render(<DealPage data={data} nav={NAV} links={productionDealPageLinks(data.deal.publicId, data.store.slug)} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(data.deal.title);
    expect(screen.getByText("$60.00 below the listed original price")).toBeTruthy();
    const get = screen.getByRole("link", { name: /^Get Deal:/ });
    expect(get.getAttribute("href")).toBe(`/out/d/${data.deal.publicId}/`);
    expect(get.getAttribute("target")).toBe("_blank");
    expect(get.getAttribute("rel")).toBe("nofollow sponsored noopener");
    const show = screen.getByRole("link", { name: /^Show code:/ });
    expect(show.getAttribute("href")).toBe(`/store/${data.store.slug}/?offer=${data.coupon!.offerId}`);
    expect(screen.getByRole("link", { name: "Black Friday" }).getAttribute("href")).toBe("/holidays/black-friday/");
    expect(screen.getByText("WorthACent may earn a commission when you buy through links on this site.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Related deals" })).toBeTruthy();
  });

  it("an ended deal says so first and has no Get Deal or coupon", () => {
    const data = sampleDealPage(now, true);
    render(<DealPage data={data} nav={NAV} links={productionDealPageLinks(data.deal.publicId, data.store.slug)} />);
    expect(screen.getByText("This deal has ended")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /^Get Deal:/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /^Show code:/ })).toBeNull();
    expect(screen.getByRole("link", { name: `See current ${data.store.name} offers` }).getAttribute("href")).toBe(`/store/${data.store.slug}/`);
  });
});

describe("holidays and special discounts", () => {
  it("the calendar lists dated occasions soonest first, each linking to its page", () => {
    render(<HolidayDirectory data={sampleHolidayDirectory(now, true)} links={productionHolidayLinks} />);
    const upcoming = screen.getByRole("heading", { name: "Upcoming dates" }).closest("section")!;
    const links = within(upcoming).getAllByRole("link");
    expect(links[0].getAttribute("href")).toBe("/holidays/christmas/");
    expect(links[0].textContent).toContain("Fri, Dec 25, 2026");
    expect(screen.getByRole("heading", { name: "Shopping seasons" })).toBeTruthy();
  });

  it("a holiday page answers when it is, and without linked offers shows an honest empty state", () => {
    render(<HolidayPage data={sampleHolidayPage(now, "christmas", true)!} nav={NAV} links={productionHolidayLinks} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Christmas 2026");
    expect(screen.getByText("In 2026, Christmas falls on Friday, December 25, 2026.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "No Christmas offers yet" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "All deals" }).getAttribute("href")).toBe("/deals/");
  });

  it("a holiday page with linked offers lists coupons and deals", () => {
    render(<HolidayPage data={sampleHolidayPage(now, "black-friday", false)!} nav={NAV} links={productionHolidayLinks} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Black Friday 2027: coupons and deals");
    expect(screen.getByRole("heading", { name: "Coupons for Black Friday" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Deals for Black Friday" })).toBeTruthy();
  });

  it("special discount pages say the merchant decides eligibility", () => {
    render(<AudiencePage data={sampleAudiencePage(now, "military", true)} nav={NAV} links={productionHolidayLinks} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Military discounts");
    expect(screen.getByText(/Each merchant decides who qualifies/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "No military discounts listed yet" })).toBeTruthy();
  });
});
