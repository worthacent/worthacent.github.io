import { HomeSectionsLoading } from "@/components/home/sections-loading";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CategoryTabs } from "@/components/home/category-tabs";
import { Carousel } from "@/components/home/carousel";
import { RelativeTime } from "@/components/home/relative-time";
import { HomeSections } from "@/components/home/sections";
import { HomeHero, HOME_H1, HOME_INTRO } from "@/components/home/hero";
import { selectHomeView } from "@/features/home/view";
import { emptyFixtures, homeFixtures } from "@/app/dev/home/_preview/fixtures";
import { renderToString } from "react-dom/server";
import { ShowMoreList } from "@/components/home/show-more";
import { ActivityPanel } from "@/components/home/activity-panel";
import { StatsBand } from "@/components/home/stats-band";
import { VerificationBadge } from "@/components/ui/verification-badge";

describe("ShowMoreList (mobile Show more, disclosure pattern)", () => {
  const items = Array.from({ length: 6 }, (_, i) => ({ key: String(i), node: <span>Item {i + 1}</span> }));
  it("marks items after the first N as hidden below 768px, with a button that controls the list", () => {
    render(<ShowMoreList items={items} initial={4} noun="stores" />);
    const lis = screen.getAllByRole("listitem");
    expect(lis.map((li) => li.className.includes("max-md:hidden"))).toEqual([false, false, false, false, true, true]);
    const button = screen.getByRole("button", { name: "Show 2 more stores" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(button.getAttribute("aria-controls")).toBe(screen.getByRole("list").id);
    expect(button.className).toContain("md:hidden"); // desktop layout unchanged
  });
  it("expands and collapses with the keyboard-operable button", () => {
    render(<ShowMoreList items={items} initial={4} noun="stores" />);
    fireEvent.click(screen.getByRole("button", { name: "Show 2 more stores" }));
    const button = screen.getByRole("button", { name: "Show fewer stores" });
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getAllByRole("listitem").some((li) => li.className.includes("max-md:hidden"))).toBe(false);
    fireEvent.click(button);
    expect(screen.getByRole("button", { name: "Show 2 more stores" })).toBeTruthy();
  });
  it("renders no button when everything fits", () => {
    render(<ShowMoreList items={items.slice(0, 3)} initial={4} noun="stores" />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("status colours (never colour alone)", () => {
  const store = { id: "s", name: "Test Store", slug: "test-store" };
  it("failed verification is red, success green, feedback blue, new gray, each with its own text", () => {
    const at = new Date().toISOString();
    render(
      <ActivityPanel
        events={[
          { id: "1", kind: "team_check_failed", at, store, offerTitle: "A", hasCode: true },
          { id: "2", kind: "team_check_worked", at, store, offerTitle: "B", hasCode: true },
          { id: "3", kind: "feedback_failed", at, store, offerTitle: "C", hasCode: true },
          { id: "4", kind: "offer_added", at, store, offerTitle: "D", hasCode: false },
        ]}
        mobileInitial={10}
      />,
    );
    const pill = (text: RegExp) => screen.getByText(text).closest("p")!.className;
    expect(pill(/team: not working/)).toContain("bg-danger-bg");
    expect(pill(/team: not working/)).not.toContain("bg-success-bg");
    expect(pill(/team: working/)).toContain("bg-success-bg");
    expect(pill(/said it didn't work/)).toContain("bg-info-bg");
    expect(pill(/not verified yet/)).toContain("bg-neutral-bg");
  });
  it("outdated verification is amber", () => {
    render(<VerificationBadge state="stale" />);
    expect(screen.getByText("Verification out of date").className).toContain("bg-featured-bg");
  });
});

describe("StatsBand", () => {
  it("shows exact counts, and the exact value next to an abbreviated one", () => {
    render(
      <StatsBand
        asOf={new Date().toISOString()}
        tiles={[
          { key: "checks30d", label: "Verification checks (last 30 days)", value: 12_870 },
          { key: "activeCoupons", label: "Active coupons", value: 1_234_567 },
        ]}
      />,
    );
    expect(screen.getByText("12,870")).toBeTruthy();
    expect(screen.getByText("1,234,567 exactly")).toBeTruthy();
    const dts = screen.getAllByRole("term");
    expect(dts[0]!.textContent).toBe("Verification checks (last 30 days)");
  });
});

describe("CategoryTabs (APG tabs, manual activation)", () => {
  const setup = () =>
    render(<CategoryTabs label="Categories" tabs={[{ id: "a", name: "Alpha" }, { id: "b", name: "Beta" }, { id: "c", name: "Gamma" }]} panels={[<p key="a">Panel A</p>, <p key="b">Panel B</p>, <p key="c">Panel C</p>]} />);

  it("has one tab stop and shows only the selected panel", () => {
    setup();
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.getAttribute("tabindex"))).toEqual(["0", "-1", "-1"]);
    expect(tabs[0]!.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel").textContent).toBe("Panel A");
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(tabs[0]!.id);
  });

  it("moves focus with arrows, Home and End without selecting; Enter or click selects", () => {
    setup();
    const tabs = screen.getAllByRole("tab");
    tabs[0]!.focus();
    fireEvent.keyDown(tabs[0]!, { key: "ArrowRight" });
    expect(document.activeElement).toBe(tabs[1]);
    expect(tabs[1]!.getAttribute("aria-selected")).toBe("false");
    fireEvent.keyDown(tabs[1]!, { key: "End" });
    expect(document.activeElement).toBe(tabs[2]);
    fireEvent.keyDown(tabs[2]!, { key: "ArrowRight" });
    expect(document.activeElement).toBe(tabs[0]);
    fireEvent.keyDown(tabs[0]!, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(tabs[2]);
    fireEvent.keyDown(tabs[2]!, { key: "Home" });
    expect(document.activeElement).toBe(tabs[0]);
    fireEvent.click(tabs[1]!);
    expect(tabs[1]!.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel").textContent).toBe("Panel B");
  });
});

describe("Carousel", () => {
  it("is a labelled list with Previous and Next buttons", () => {
    render(
      <Carousel label="hottest picks" itemCount={2}>
        <li>One</li>
        <li>Two</li>
      </Carousel>,
    );
    expect(screen.getByRole("list", { name: "hottest picks" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Previous hottest picks" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Next hottest picks" })).toBeTruthy();
  });
});

describe("RelativeTime", () => {
  const iso = "2026-12-14T10:00:00.000Z";
  it("server HTML shows the absolute date (cache-safe, no hydration mismatch)", () => {
    const html = renderToString(<RelativeTime iso={iso} prefix="Verified" />);
    expect(html).toContain(`dateTime="${iso}"`);
    expect(html).not.toMatch(/ago/);
  });
  it("the browser shows a relative time", () => {
    render(<RelativeTime iso={new Date(Date.now() - 2 * 3_600_000).toISOString()} />);
    expect(screen.getByText(/2 hours ago/)).toBeTruthy();
  });
});

describe("homepage composition", () => {
  const now = new Date();

  it("hero has the approved H1, description and no search without a destination page", () => {
    const { container } = render(<HomeHero />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Find Coupon Codes, Promo Codes & Shopping Deals");
    expect(HOME_H1).toBe("Find Coupon Codes, Promo Codes & Shopping Deals");
    expect(HOME_INTRO).toBe("Discover coupon codes, explore shopping deals, and check verification history before you shop.");
    expect(container.querySelectorAll("input, a, button")).toHaveLength(0);
  });

  it("production with an empty database renders no sections, links or buttons", () => {
    const view = selectHomeView(emptyFixtures(now), { now, howWeVerifyApproved: false, azDirectoryAvailable: false });
    const { container } = render(<HomeSections view={view} nav={{}} />);
    expect(container.querySelectorAll("section, a, button")).toHaveLength(0);
  });

  it("full fixtures render every section in order, with one h2 each", () => {
    const view = selectHomeView(homeFixtures(now), { now, howWeVerifyApproved: true, azDirectoryAvailable: true });
    const { container } = render(<HomeSections view={view} nav={{ includePlanned: true }} actionsAvailable howWeVerifyDraft />);
    const ids = [...container.querySelectorAll("[data-home-section]")].map((s) => s.getAttribute("data-home-section"));
    expect(ids).toEqual(expect.arrayContaining(["home-stores", "home-coupons", "home-categories", "home-picks", "home-deals", "home-reviews", "home-verify", "home-az"]));
    expect(ids.indexOf("home-stores")).toBeLessThan(ids.indexOf("home-coupons"));
    expect(ids.indexOf("home-coupons")).toBeLessThan(ids.indexOf("home-categories"));
    for (const s of container.querySelectorAll("section[data-home-section]")) expect(within(s as HTMLElement).getAllByRole("heading", { level: 2 })).toHaveLength(1);
    // Mobile limits (owner review §6): 4 stores, 3 coupons, 4 per category, 5 deals.
    expect(screen.getByRole("button", { name: /^Show \d+ more stores$/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Show \d+ more coupons$/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Show \d+ more deals$/ })).toBeTruthy();
    expect(screen.getByText(/Hidden in production until the verification processes/)).toBeTruthy();
    expect(screen.getByRole("heading", { name: "What each status means" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Verification is not a guarantee" })).toBeTruthy();
  });

  it("in production, sections link only to built pages (stores, A–Z, categories, deals, articles), with no coupon action buttons (no dead links)", () => {
    // Production passes azDirectoryAvailable = isRouteShown("storesLetter"), true from Phase 5.
    const view = selectHomeView(homeFixtures(now), { now, howWeVerifyApproved: false, azDirectoryAvailable: true });
    const { container } = render(<HomeSections view={view} nav={{}} />);
    const hrefs = [...container.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(hrefs.length).toBeGreaterThan(0);
    // Store pages (Phase 4), the directories and category pages (Phase 5), deal pages (Phase 6) and article pages
    // (Phase 8E; guides come only from published articles) exist; reveal URLs stay unlinked.
    for (const href of hrefs) expect(href).toMatch(/^\/(?:store\/[a-z0-9-]+\/(?:reviews\/)?|stores\/(?:[a-z]\/|0-9\/)?|category\/[a-z0-9-]+\/|deals\/|deal\/[a-z0-9-]+\/|blog\/(?:[a-z0-9-]+\/)?)$/);
    expect(hrefs).toContain("/blog/");
    expect(hrefs).toContain("/deals/");
    expect(hrefs).toContain("/deal/sample-deal-1/");
    expect(hrefs).toContain("/stores/a/");
    expect(hrefs).toContain("/stores/0-9/");
    expect(screen.queryByRole("button", { name: /get code|get deal/i })).toBeNull();
    // Get Deal on deal cards is a link to the deal page (which explains the offer before the click-out).
    for (const link of screen.getAllByRole("link", { name: /^Get deal:/ })) expect(link.getAttribute("href")).toMatch(/^\/deal\/[a-z0-9-]+\/$/);
    expect(screen.queryByRole("link", { name: /^Show code/i })).toBeNull();
  });

  it("never renders a coupon code", () => {
    const view = selectHomeView(homeFixtures(now), { now, howWeVerifyApproved: true, azDirectoryAvailable: true });
    act(() => {
      render(<HomeSections view={view} nav={{ includePlanned: true }} actionsAvailable />);
    });
    expect(document.body.innerHTML).not.toMatch(/data-code|SAVE\d+/);
  });
});

describe("homepage sections loading state (CLS fix)", () => {
  it("reserves at least 75% of the viewport and announces loading, with decorative placeholders only", () => {
    const { container } = render(<HomeSectionsLoading />);
    const status = screen.getByRole("status");
    expect(status.className).toContain("min-h-[75vh]");
    expect(status.textContent).toBe("Loading stores");
    expect(container.querySelectorAll('[aria-hidden="true"]').length).toBe(9);
    expect(container.querySelectorAll("a, button, img").length).toBe(0);
  });
});
