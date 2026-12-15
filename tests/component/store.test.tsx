import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShowCodeLink } from "@/components/store/offer-links";
import { OfferBrowser } from "@/components/store/offer-browser";
import { RevealDialog } from "@/components/store/reveal-dialog";
import { VoteButtons } from "@/components/store/vote-buttons";
import type { OfferView, RevealOffer } from "@/features/store-page/types";

const offer = (id: string, extra: Partial<OfferView> = {}): OfferView => ({
  offerId: id,
  hasCode: true,
  offerType: "percent",
  discount: { unit: "percent", value: 20 },
  title: `Sample offer ${id}`,
  appliesTo: "storewide",
  stacking: "unknown",
  featured: false,
  staffPick: false,
  verification: { status: "unverified", successCount: 0, failureCount: 0 },
  votes: { worked: 0, failed: 0 },
  history: [],
  createdAt: "2026-12-10T00:00:00Z",
  revealHref: `/store/s/?offer=${id}`,
  outHref: `/out/c/${id}/`,
  state: "unverified",
  headline: "20% OFF",
  discountKind: "percent",
  ...extra,
});

const reveal: RevealOffer = {
  offerId: "SmplOffer001",
  title: "Sample: 20% off sitewide",
  headline: "20% OFF",
  code: "SAMPLE20",
  appliesTo: "storewide",
  stacking: "not_allowed",
  state: "verified",
  shopHref: "/out/c/SmplOffer001/",
};

afterEach(() => vi.restoreAllMocks());

describe("ShowCodeLink (two-tab flow)", () => {
  it("opens the reveal in a new tab and sends this tab to the outbound redirect", () => {
    const tab = { opener: {} } as unknown as Window;
    const open = vi.spyOn(window, "open").mockReturnValue(tab);
    const assign = vi.fn();
    vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, href: "http://localhost/store/s/", assign } as Location);
    render(<ShowCodeLink revealHref="/store/s/?offer=A" outHref="/out/c/A/" ariaLabel="Show code: A">Show Code</ShowCodeLink>);
    const link = screen.getByRole("link", { name: "Show code: A" });
    expect(link.getAttribute("href")).toBe("/store/s/?offer=A");
    const notPrevented = fireEvent.click(link);
    expect(open).toHaveBeenCalledWith("http://localhost/store/s/?offer=A", "_blank");
    expect(tab.opener).toBeNull();
    expect(assign).toHaveBeenCalledWith("/out/c/A/");
    expect(notPrevented).toBe(false);
  });

  it("follows the reveal link in this tab when the popup is blocked", () => {
    vi.spyOn(window, "open").mockReturnValue(null);
    render(<ShowCodeLink revealHref="/store/s/?offer=B" outHref="/out/c/B/" ariaLabel="Show code: B">Show Code</ShowCodeLink>);
    expect(fireEvent.click(screen.getByRole("link"))).toBe(true); // default navigation proceeds
  });

  it("leaves modified clicks (new tab) to the browser", () => {
    const open = vi.spyOn(window, "open");
    render(<ShowCodeLink revealHref="/store/s/?offer=C" outHref="/out/c/C/" ariaLabel="Show code: C">Show Code</ShowCodeLink>);
    fireEvent.click(screen.getByRole("link"), { ctrlKey: true });
    expect(open).not.toHaveBeenCalled();
  });
});

describe("RevealDialog", () => {
  it("shows the code without copying it, and copies only on Copy", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    render(<RevealDialog offer={reveal} store={{ name: "A-Sample Store" }} closeHref="/store/s/" />);
    expect((screen.getByLabelText("Coupon code") as HTMLInputElement).value).toBe("SAMPLE20");
    expect(writeText).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy" })));
    expect(writeText).toHaveBeenCalledWith("SAMPLE20");
    expect(screen.getByText("Code copied to clipboard.")).toBeTruthy();
    expect(screen.getByText("Cannot be combined with other offers")).toBeTruthy();
    expect(screen.getByRole("link", { name: /Shop at A-Sample Store/ }).getAttribute("href")).toBe("/out/c/SmplOffer001/");
  });

  it("selects the code for manual copying when the clipboard fails", async () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) }, configurable: true });
    render(<RevealDialog offer={reveal} store={{ name: "A-Sample Store" }} closeHref="/store/s/" />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Copy" })));
    expect(screen.getByText(/Copying did not work in this browser/)).toBeTruthy();
    const input = screen.getByLabelText("Coupon code") as HTMLInputElement;
    expect(input.value.substring(input.selectionStart ?? 0, input.selectionEnd ?? 0)).toBe("SAMPLE20");
  });

  it("shows no code box and no feedback for a code-less offer", () => {
    const noCode: RevealOffer = { ...reveal, code: undefined };
    render(<RevealDialog offer={noCode} store={{ name: "A-Sample Store" }} closeHref="/store/s/" />);
    expect(screen.queryByLabelText("Coupon code")).toBeNull();
    expect(screen.queryByText("Did this code work?")).toBeNull();
    expect(screen.getByText(/No code is needed for this offer/)).toBeTruthy();
  });
});

describe("VoteButtons", () => {
  it("posts the answer, marks it pressed and says feedback is not verification", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response('{"ok":true}', { status: 200 }));
    render(<VoteButtons offerId="SmplOffer001" />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Yes" })));
    expect(fetchMock).toHaveBeenCalledWith("/api/offers/SmplOffer001/vote/", expect.objectContaining({ method: "POST", body: '{"vote":"worked"}' }));
    expect(screen.getByRole("button", { name: "Yes" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("status").textContent).toContain("not as verification");
  });

  it("explains rate limiting", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 429 }));
    render(<VoteButtons offerId="SmplOffer001" />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "No" })));
    expect(screen.getByRole("status").textContent).toContain("Too many answers");
  });

  it("saves nothing in the development preview", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    render(<VoteButtons offerId="SmplOffer001" preview />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "No" })));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toContain("Preview: not saved.");
  });
});

describe("OfferBrowser filters", () => {
  const verified = [offer("V1", { state: "verified" })];
  const other = [offer("O1", { discount: { unit: "amount", amountMinor: 1000, currency: "USD" }, discountKind: "amount", headline: "$10 OFF" })];
  const codeless = [offer("D1", { hasCode: false, offerType: "sale", discount: undefined, discountKind: "other", headline: "SALE" })];

  it("filters by coupon type and discount type, hiding emptied sections", () => {
    render(<OfferBrowser storeName="S" verified={verified} other={other} codeless={codeless} deals={[]} />);
    expect(screen.getAllByRole("article")).toHaveLength(3);
    fireEvent.change(screen.getByLabelText("Coupon type"), { target: { value: "deals" } });
    expect(screen.getAllByRole("article").map((a) => a.getAttribute("data-offer-id"))).toEqual(["D1"]);
    expect(screen.queryByRole("heading", { name: "Verified S coupon codes" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Coupon type"), { target: { value: "all" } });
    fireEvent.change(screen.getByLabelText("Discount type"), { target: { value: "amount" } });
    expect(screen.getAllByRole("article").map((a) => a.getAttribute("data-offer-id"))).toEqual(["O1"]);
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getAllByRole("article")).toHaveLength(3);
  });

  it("uses Show Code for codes and Get Deal (new tab) for code-less offers", () => {
    render(<OfferBrowser storeName="S" verified={verified} other={[]} codeless={codeless} deals={[]} />);
    const deal = within(screen.getByRole("article", { name: "Sample offer D1" })).getByRole("link", { name: /Get Deal/ });
    expect(deal.getAttribute("target")).toBe("_blank");
    expect(deal.getAttribute("rel")).toBe("nofollow sponsored noopener");
    expect(deal.getAttribute("href")).toBe("/out/c/D1/");
    expect(within(screen.getByRole("article", { name: "Sample offer V1" })).getByRole("link", { name: /Show Code/ }).getAttribute("href")).toBe("/store/s/?offer=V1");
  });
});
