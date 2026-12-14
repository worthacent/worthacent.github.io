import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HeaderDesktop } from "@/components/layout/header-desktop";
import { HeaderMobile } from "@/components/layout/header-mobile";
import { FooterGroup } from "@/components/layout/footer-group";
import { Logo } from "@/components/layout/logo";
import { Dialog } from "@/components/ui/dialog";
import { SAMPLE_PREVIEW, SAMPLE_PREVIEW_SIGNED_IN } from "@/app/dev/components/_showcase/sample-data";
import { useState } from "react";

vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ results: [] }), { status: 200 })));

describe("production navigation (no planned routes)", () => {
  it("desktop header renders no links or buttons while no destination page exists", () => {
    const { container } = render(<HeaderDesktop nav={{}} />);
    expect(container.querySelectorAll("a, button, input")).toHaveLength(0);
    expect(screen.queryByRole("navigation")).toBeNull();
  });

  it("mobile header renders nothing while there is nothing to show", () => {
    const { container } = render(<HeaderMobile nav={{}} />);
    expect(container.innerHTML).toBe("");
  });

  it("the logo links home with an accessible name", () => {
    render(<Logo />);
    expect(screen.getByRole("link", { name: "WorthACent home" }).getAttribute("href")).toBe("/");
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
    expect(screen.getByRole("link", { name: "A-Sample Store 1" }).getAttribute("href")).toBe("/store/a-sample-store-1/");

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
    expect(screen.getByRole("link", { name: "Sample Category 1" }).getAttribute("href")).toBe("/category/sample-category-1/");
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
