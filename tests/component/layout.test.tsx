import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HeaderDesktop } from "@/components/layout/header-desktop";
import { HeaderMobile } from "@/components/layout/header-mobile";
import { CategoriesPanel, HolidaysPanel } from "@/components/layout/nav-panels";
import { FooterGroup } from "@/components/layout/footer-group";
import { BrandLogoImage, Logo } from "@/components/layout/logo";
import { Dialog } from "@/components/ui/dialog";
import { SAMPLE_PREVIEW, SAMPLE_PREVIEW_SIGNED_IN } from "@/app/dev/components/_showcase/sample-data";
import { useState } from "react";

vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ results: [] }), { status: 200 })));

describe("production navigation (no planned routes)", () => {
  // Phase 5: the Stores and Categories menus exist; submit, sign-in, deals and holidays do not yet.
  const BUILT =
    /^\/(?:stores\/(?:[a-z]\/|0-9\/)?|categories\/|category\/[a-z0-9-]+\/(?:[a-z0-9-]+\/)?|store\/[a-z0-9-]+\/|search\/(?:\?.*)?|deals\/|deal\/[a-z0-9-]+\/|holidays\/(?:[a-z0-9-]+\/)?|student-discounts\/|military-discounts\/|login\/|submit-(?:deal|review|coupon)\/)?$/;

  it("desktop header shows the Stores, Categories and Holidays menus, the Deals link and the store search, and nothing unbuilt", () => {
    const { container } = render(<HeaderDesktop nav={{}} />);
    const main = screen.getByRole("navigation", { name: "Main" });
    expect([...main.querySelectorAll("button[aria-expanded]")].map((b) => b.textContent?.trim())).toEqual(["Stores", "Categories", "Holidays"]);
    // Phase 6: Deals is a plain link (no menu).
    expect(screen.getByRole("link", { name: "Deals" }).getAttribute("href")).toBe("/deals/");
    for (const a of container.querySelectorAll("a")) expect(a.getAttribute("href")).toMatch(BUILT);
    // Phase 7: a guest sees Sign in and the Submit + menu (account menu only when signed in).
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login/");
    expect(screen.getByRole("button", { name: /submit/i })).toBeTruthy();
    expect(screen.queryByTestId("account-panel")).toBeNull();
    expect([...container.querySelectorAll("input")].map((i) => i.getAttribute("role"))).toEqual(["combobox"]);
    expect(screen.getByRole("combobox").getAttribute("placeholder")).toBe("Search stores");
  });

  it("mobile header shows the search button and a menu with only built pages", () => {
    const { container } = render(<HeaderMobile nav={{}} />);
    expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Search stores", "Open menu"]);
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const main = screen.getByRole("navigation", { name: "Main" });
    expect([...main.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["/stores/", "/categories/", "/deals/", "/holidays/"]);
    for (const a of [...container.querySelectorAll("a"), ...document.querySelectorAll("dialog a")]) expect(a.getAttribute("href")).toMatch(BUILT);
  });

  it("the logo links home with one accessible name and the official image", () => {
    render(<Logo />);
    const link = screen.getByRole("link", { name: "WorthACent homepage" });
    expect(link.getAttribute("href")).toBe("/");
    const img = link.querySelector("img")!;
    // Decorative inside the named link: no second announcement.
    expect(img.getAttribute("alt")).toBe("");
    expect(img.getAttribute("srcset")).toBe(
      "/brand/logos/light/logo-400x100.png 400w, /brand/logos/light/logo-600x150.png 600w, /brand/logos/light/logo-1200x300.png 1200w",
    );
    expect(img.getAttribute("sizes")).toBe("(min-width: 640px) 168px, 160px");
    expect([img.getAttribute("width"), img.getAttribute("height")]).toEqual(["400", "100"]);
    // Above the fold: never lazy.
    expect(img.getAttribute("loading")).toBe("eager");
    expect(img.getAttribute("fetchpriority")).toBe("high");
  });

  it("the footer logo is lazy and the dark variant uses the dark files", () => {
    const { container } = render(
      <>
        <Logo size="footer" />
        <BrandLogoImage tone="dark" size="footer" />
      </>,
    );
    const [footer, dark] = Array.from(container.querySelectorAll("img"));
    expect(footer?.getAttribute("loading")).toBe("lazy");
    expect(footer?.getAttribute("sizes")).toBe("176px");
    expect(dark?.getAttribute("src")).toBe("/brand/logos/dark/logo-400x100.png");
  });
});

describe("desktop header preview (showcase)", () => {
  it("shows Stores, Categories, Deals and Holidays, then search, Sign in and Submit", () => {
    render(<HeaderDesktop nav={{ includePlanned: true }} preview={SAMPLE_PREVIEW} />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    const top = Array.from(nav.querySelectorAll(":scope > ul > li")).map((li) => li.querySelector("a, button")?.textContent);
    expect(top).toEqual(["Stores", "Categories", "Deals", "Holidays"]);
    expect(screen.getByRole("link", { name: "Deals" }).getAttribute("href")).toBe("/deals/");
    expect(screen.getByRole("combobox", { name: "Search stores" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login/");
  });

  it("Submit menu lists the three actions in the required order", () => {
    render(<HeaderDesktop nav={{ includePlanned: true }} preview={SAMPLE_PREVIEW} />);
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    const links = ["Add a Hot Deal", "Write a Review", "Submit a Coupon"].map((name) => screen.getByRole("link", { name }));
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/submit-deal/", "/submit-review/", "/submit-coupon/"]);
  });

  it("Stores panel: A–Z + # tabs, sample stores for the selected letter, empty state, arrow-key tabs", () => {
    render(<HeaderDesktop nav={{ includePlanned: true }} preview={SAMPLE_PREVIEW} />);
    fireEvent.click(screen.getByRole("button", { name: "Stores" }));
    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(27);
    expect(tabs.at(-1)?.textContent).toContain("#");
    expect(tabs[0]?.getAttribute("aria-selected")).toBe("true");
    // Sample stores open the store preview, never a production URL with a sample slug (Phase 6).
    expect(screen.getByRole("link", { name: "A-Sample Store 1" }).getAttribute("href")).toBe("/dev/store/");

    fireEvent.keyDown(tabs[0]!, { key: "ArrowRight" });
    expect(screen.getAllByRole("tab")[1]?.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(screen.getAllByRole("tab")[1]);
    expect(screen.getByRole("link", { name: "B-Sample Store 1" })).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: /starting with Q/ }));
    expect(screen.getByText(/No published stores under “Q” yet/)).toBeTruthy();

    fireEvent.keyDown(screen.getByRole("tab", { name: /starting with Q/ }), { key: "End" });
    expect(screen.getByRole("link", { name: "1-Sample Store" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /All stores starting with “#”/ }).getAttribute("href")).toBe("/stores/0-9/");
  });

  it("Categories panel shows at most 4 subcategories per parent", () => {
    render(<HeaderDesktop nav={{ includePlanned: true }} preview={SAMPLE_PREVIEW} />);
    fireEvent.click(screen.getByRole("button", { name: "Categories" }));
    expect(screen.getByRole("link", { name: "Sample Category 1" }).getAttribute("href")).toBe("/dev/directory/?view=category");
    expect(screen.getByRole("link", { name: "Sample Subcategory 1.4" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Sample Subcategory 1.5" })).toBeNull();
  });

  it("Stores panel (API mode) loads the letter from /api/nav/stores/ and offers a retry after an error", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<HeaderDesktop nav={{ includePlanned: true }} preview={{ ...SAMPLE_PREVIEW, stores: undefined as never }} />);
    fireEvent.click(screen.getByRole("button", { name: "Stores" }));
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe("/api/nav/stores/?letter=a");
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("signed-in preview shows the account menu instead of Sign in", () => {
    render(<HeaderDesktop nav={{ includePlanned: true }} preview={SAMPLE_PREVIEW_SIGNED_IN} />);
    expect(screen.queryByRole("link", { name: "Sign in" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Sample User/ }));
    expect(screen.getByRole("link", { name: "My account" }).getAttribute("href")).toBe("/account/");
  });
});

describe("mobile header preview", () => {
  it("☰ opens a full-screen menu dialog with Submit actions and nav links; ✕ closes it", () => {
    render(<HeaderMobile nav={{ includePlanned: true }} preview={SAMPLE_PREVIEW} />);
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const dialog = screen.getByRole("dialog", { name: "Menu" });
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(within(dialog).getByRole("link", { name: "Add a Hot Deal" })).toBeTruthy();
    expect(within(dialog).getByRole("link", { name: "Stores" }).getAttribute("href")).toBe("/stores/");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close menu" }));
    expect(dialog.hasAttribute("open")).toBe(false);
  });

  it("the search button opens a full-screen search with its own close button", () => {
    render(<HeaderMobile nav={{ includePlanned: true }} preview={SAMPLE_PREVIEW} />);
    fireEvent.click(screen.getByRole("button", { name: "Search stores" }));
    const dialog = screen.getByRole("dialog", { name: "Search stores" });
    expect(within(dialog).getByRole("combobox", { name: "Search stores" })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close search" }));
    expect(dialog.hasAttribute("open")).toBe(false);
  });
});

describe("Dialog", () => {
  function Demo() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Open
        </button>
        <Dialog open={open} onClose={() => setOpen(false)} title="Sample">
          <p>Body</p>
        </Dialog>
      </>
    );
  }

  it("is labelled by its title, closes on Esc (cancel) and returns focus to the opener", () => {
    render(<Demo />);
    const opener = screen.getByRole("button", { name: "Open" });
    opener.focus();
    fireEvent.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Sample" });
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(document.documentElement.style.overflow).toBe("hidden");
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    expect(dialog.hasAttribute("open")).toBe(false);
    expect(document.activeElement).toBe(opener);
    expect(document.documentElement.style.overflow).toBe("");
  });

  it("closes on a backdrop click (click on the dialog element itself)", () => {
    render(<Demo />);
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    const dialog = screen.getByRole("dialog", { name: "Sample" });
    fireEvent.click(dialog);
    expect(dialog.hasAttribute("open")).toBe(false);
  });
});

describe("FooterGroup accordion", () => {
  it("toggles aria-expanded and the panel on small screens", () => {
    render(
      <FooterGroup title="Savings">
        <a href="/deals/">Hot deals</a>
      </FooterGroup>,
    );
    const button = screen.getByRole("button", { name: "Savings" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    const panel = document.getElementById(button.getAttribute("aria-controls")!)!;
    expect(panel.className).toContain("hidden");
    fireEvent.click(button);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(panel.className).not.toMatch(/(^|\s)hidden(\s|$)/);
  });
});

describe("Phase 2 review changes", () => {
  it("mobile menu lists navigation before the Submit section", () => {
    render(<HeaderMobile nav={{ includePlanned: true }} preview={SAMPLE_PREVIEW} />);
    fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
    const dialog = screen.getByRole("dialog", { name: "Menu" });
    const labels = Array.from(dialog.querySelectorAll("a[href]")).map((a) => a.textContent?.trim());
    expect(labels.slice(1)).toEqual(["Sign in", "Stores", "Categories", "Deals", "Holidays", "Add a Hot Deal", "Write a Review", "Submit a Coupon"]);
  });

  it("Stores panel has a View all stores link to /stores/", () => {
    render(<HeaderDesktop nav={{ includePlanned: true }} preview={SAMPLE_PREVIEW} />);
    fireEvent.click(screen.getByRole("button", { name: "Stores" }));
    expect(screen.getByRole("link", { name: "View all stores" }).getAttribute("href")).toBe("/stores/");
  });

  it("account menu ends with Sign out and keeps the full name available", () => {
    render(<HeaderDesktop nav={{ includePlanned: true }} preview={SAMPLE_PREVIEW_SIGNED_IN} />);
    const trigger = screen.getByRole("button", { name: /Sample User With A Long Display Name/ });
    fireEvent.click(trigger);
    expect(screen.getByRole("button", { name: "Sign out" })).toBeTruthy();
  });
});

describe("production menu data (D-058)", () => {
  it("Categories panel without a preview loads /api/nav/categories/ and shows the published tree", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ results: [{ name: "Beauty", slug: "beauty", children: [{ name: "Makeup", slug: "makeup" }] }] }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<CategoriesPanel nav={{ includePlanned: true }} />);
    expect(screen.getByRole("status").textContent).toContain("Loading categories");
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe("/api/nav/categories/");
    expect((await screen.findByRole("link", { name: "Beauty" })).getAttribute("href")).toBe("/category/beauty/");
    expect(screen.getByRole("link", { name: "Makeup" }).getAttribute("href")).toBe("/category/beauty/makeup/");
  });

  it("Categories panel offers a retry after an error", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<CategoriesPanel nav={{ includePlanned: true }} />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("Holidays panel without a preview shows the calculated upcoming dates", () => {
    vi.useFakeTimers({ now: new Date("2027-11-20T15:00:00Z"), toFake: ["Date"] });
    try {
      render(<HolidaysPanel nav={{ includePlanned: true }} />);
      const links = screen.getAllByRole("link").map((a) => a.textContent);
      expect(links.slice(0, 3)).toEqual(["ThanksgivingThu, Nov 25", "Black FridayFri, Nov 26", "Cyber MondayMon, Nov 29"]);
      expect(links.filter((t) => t !== "All holidays")).toHaveLength(8);
      expect(screen.getByRole("link", { name: /Black Friday/ }).getAttribute("href")).toBe("/holidays/black-friday/");
    } finally {
      vi.useRealTimers();
    }
  });
});
