import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SearchCombobox } from "@/components/layout/search-combobox";
import { routerPush } from "./navigation-mock";

const SAMPLES = [
  { name: "A-Sample Store 1", slug: "a-sample-store-1", domain: "a-sample-store-1.example" },
  { name: "A-Sample Store 2", slug: "a-sample-store-2", domain: null },
  { name: "B-Sample Store 1", slug: "b-sample-store-1", domain: null },
];

const input = () => screen.getByRole("combobox", { name: "Search stores" });
async function type(value: string) {
  fireEvent.change(input(), { target: { value } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(250); // debounce
  });
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("SearchCombobox (showcase sample mode)", () => {
  it("is a labelled combobox, collapsed until there are results", () => {
    render(<SearchCombobox sampleStores={SAMPLES} includePlanned />);
    expect(input().getAttribute("aria-expanded")).toBe("false");
    expect(input().getAttribute("aria-autocomplete")).toBe("list");
    expect(screen.getByRole("search", { name: "Stores" })).toBeTruthy();
  });

  it("suggests stores by prefix, announces the count and adds 'See all results' when the search page exists", async () => {
    render(<SearchCombobox sampleStores={SAMPLES} includePlanned />);
    fireEvent.focus(input());
    await type("a-s");
    expect(input().getAttribute("aria-expanded")).toBe("true");
    const options = screen.getAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual([
      expect.stringContaining("A-Sample Store 1"),
      expect.stringContaining("A-Sample Store 2"),
      expect.stringContaining("See all results for “a-s”"),
    ]);
    expect(screen.getByRole("status").textContent).toBe("2 stores found");
  });

  it("offers 'See all results' in production too, now that the search page exists (Phase 5)", async () => {
    render(<SearchCombobox sampleStores={SAMPLES} />);
    fireEvent.focus(input());
    await type("a-s");
    expect(screen.getAllByRole("option")).toHaveLength(3);
    expect(screen.getAllByRole("option").at(-1)?.textContent).toContain("See all results");
  });

  it("moves the active option with the arrow keys and opens it with Enter", async () => {
    render(<SearchCombobox sampleStores={SAMPLES} includePlanned />);
    fireEvent.focus(input());
    await type("a-s");
    fireEvent.keyDown(input(), { key: "ArrowDown" });
    fireEvent.keyDown(input(), { key: "ArrowDown" });
    const active = input().getAttribute("aria-activedescendant")!;
    expect(document.getElementById(active)?.getAttribute("aria-selected")).toBe("true");
    expect(document.getElementById(active)?.textContent).toContain("A-Sample Store 2");
    fireEvent.keyDown(input(), { key: "Enter" });
    // Sample stores open the store preview (the active option was checked above).
    expect(routerPush).toHaveBeenCalledWith("/dev/store/");
  });

  it("Enter with no active option goes to the full results page", async () => {
    render(<SearchCombobox sampleStores={SAMPLES} includePlanned />);
    fireEvent.focus(input());
    await type("a s&x");
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(routerPush).toHaveBeenCalledWith("/search/?q=a%20s%26x");
  });

  it("shows an honest no-match message", async () => {
    render(<SearchCombobox sampleStores={SAMPLES} />);
    fireEvent.focus(input());
    await type("zzqsv");
    expect(screen.getByText(/No stores match/, { selector: "p:not([role])" }).textContent).toBe("No stores match “zzqsv”.");
    expect(screen.getByRole("status").textContent).toBe("No stores match zzqsv");
  });

  it("Esc closes the list first, then clears the text", async () => {
    render(<SearchCombobox sampleStores={SAMPLES} />);
    fireEvent.focus(input());
    await type("a-s");
    fireEvent.keyDown(input(), { key: "Escape" });
    expect(input().getAttribute("aria-expanded")).toBe("false");
    expect((input() as HTMLInputElement).value).toBe("a-s");
    fireEvent.keyDown(input(), { key: "Escape" });
    expect((input() as HTMLInputElement).value).toBe("");
  });

  it("limits input to 64 characters", () => {
    render(<SearchCombobox sampleStores={SAMPLES} />);
    expect(input().getAttribute("maxlength")).toBe("64");
  });
});

describe("SearchCombobox (API mode)", () => {
  it("requests /api/search/stores/ with an encoded query and renders the results", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ results: [{ name: "Result Store", slug: "result-store", domain: null }] }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<SearchCombobox />);
    fireEvent.focus(input());
    await type("r&s");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe("/api/search/stores/?q=r%26s");
    expect(await screen.findByRole("option", { name: /Result Store/ })).toBeTruthy();
  });

  it("shows an error message when the service fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    render(<SearchCombobox />);
    fireEvent.focus(input());
    await type("abc");
    expect(await screen.findByText(/Search is unavailable right now/, { selector: "p:not([role])" })).toBeTruthy();
  });
});
