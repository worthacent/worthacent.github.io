import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PopularStoreChips } from "@/components/home/hero";
import { HomeSections } from "@/components/home/sections";
import { StoreCard } from "@/components/home/store-card";
import { HolidaysPanel } from "@/components/layout/nav-panels";
import { MerchantLogo } from "@/components/ui/merchant-logo";
import { referenceNav, referenceView } from "@/app/dev/home/reference/_data";

const nav = { includePlanned: true };

describe("merchant profile cards (real reference data, D-055)", () => {
  const profile = {
    id: "s1",
    name: "Example Merchant",
    slug: "example-merchant",
    domain: "merchant.test",
    activeCoupons: 0,
    verifiedCoupons: 0,
    featured: false,
    profile: { description: "Sells things." },
  };

  it("shows the domain and description and no offer figures", () => {
    const { container } = render(<StoreCard store={profile} nav={nav} />);
    expect(screen.getByText("merchant.test")).toBeTruthy();
    expect(screen.getByText("Sells things.")).toBeTruthy();
    expect(container.textContent).not.toMatch(/codes?\b|verified|Best:/);
  });

  it("cards without a profile still show the offer figures (production unchanged)", () => {
    const { profile: _omit, ...offers } = { ...profile, activeCoupons: 3, verifiedCoupons: 1 };
    void _omit;
    const { container } = render(<StoreCard store={offers} nav={nav} />);
    expect(container.textContent).toContain("3 codes");
    expect(container.textContent).toContain("1 verified");
  });

  it("the reference homepage renders real categories with profile cards only", () => {
    const { container } = render(<HomeSections view={referenceView()} nav={nav} />);
    const tabs = screen.getAllByRole("tab").map((t) => t.textContent);
    expect(tabs).toContain("Sportswear & Shoes");
    expect(tabs).toContain("Electronics");
    expect(container.textContent).not.toMatch(/Sample|Example|\bcodes?\b|verified|% off/i);
    expect(screen.getByRole("heading", { name: "Browse stores A–Z" })).toBeTruthy();
  });
});

describe("merchant logos", () => {
  it("is decorative (the name is always shown next to it)", () => {
    const { container } = render(<MerchantLogo name="Acme" src="/logo.svg" size={44} />);
    const img = container.querySelector("img")!;
    expect(img.getAttribute("alt")).toBe("");
    expect(img.closest("[aria-hidden='true']")).not.toBeNull();
  });

  it("falls back to initials when the image fails to load", () => {
    const { container } = render(<MerchantLogo name="Acme Store" src="/missing.svg" size={44} />);
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toBe("AS");
  });

  it("wide: square and wide logos share one full-width box and keep their own aspect ratio", () => {
    const { container } = render(
      <>
        <MerchantLogo name="Square" src="/square.svg" size={56} wide />
        <MerchantLogo name="Long Wordmark" src="/wide.svg" size={56} wide />
        <MerchantLogo name="No Logo" size={56} wide />
      </>,
    );
    const boxes = Array.from(container.children) as HTMLElement[];
    for (const box of boxes) {
      expect(box.className).toContain("w-full");
      expect(box.style.height).toBe("56px");
    }
    for (const img of container.querySelectorAll("img")) {
      // Never cropped (cover) or stretched (fill): contain inside the box.
      expect(img.className).toContain("object-contain");
      expect(img.className).toContain("size-full");
    }
    expect(boxes[2]?.textContent).toBe("NL");
  });

  it("profile cards put every logo in the same wide box; offer cards keep the square tile", () => {
    const { container } = render(
      <>
        <StoreCard store={{ id: "a", name: "Alpha", slug: "alpha", activeCoupons: 0, verifiedCoupons: 0, featured: false, logoUrl: "/a.svg", profile: { description: "A." } }} nav={nav} />
        <StoreCard store={{ id: "b", name: "Beta", slug: "beta", activeCoupons: 2, verifiedCoupons: 0, featured: false, logoUrl: "/b.svg" }} nav={nav} />
      </>,
    );
    const [profileBox, offerBox] = Array.from(container.querySelectorAll("img")).map((i) => i.parentElement as HTMLElement);
    expect(profileBox?.className).toContain("w-full");
    expect(profileBox?.style.height).toBe("56px");
    expect(offerBox?.style.width).toBe("44px");
    expect(offerBox?.style.height).toBe("44px");
  });

  it("chips show symbol logos and an optional heading", () => {
    const view = referenceView();
    render(<PopularStoreChips stores={view.chips!} nav={nav} heading="Stores:" />);
    expect(screen.getByRole("heading", { name: "Stores:" })).toBeTruthy();
    const withLogo = view.chips!.filter((c) => c.logoUrl).map((c) => c.slug).sort();
    expect(withLogo).toEqual(["adidas", "hp", "nike", "target", "the-home-depot", "under-armour", "walmart"]);
  });
});

describe("Holidays dropdown", () => {
  it("lists upcoming real events with their dates", () => {
    const { holidays } = referenceNav(new Date("2026-12-14T15:00:00Z"));
    render(<HolidaysPanel holidays={holidays} nav={nav} />);
    const first = screen.getAllByRole("link")[0];
    expect(within(first).getByText("Christmas")).toBeTruthy();
    expect(within(first).getByText("Fri, Dec 25")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Presidents' Day/ }).textContent).toContain("Mon, Feb 15, 2027");
  });
});
