import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DisclosureMenu, MenuGroup } from "@/components/ui/disclosure-menu";
import { navigationState } from "./navigation-mock";

function Menus() {
  return (
    <MenuGroup>
      <DisclosureMenu label="Stores">
        <a href="/a/">First</a>
        <a href="/b/">Second</a>
        <a href="/c/">Third</a>
      </DisclosureMenu>
      <DisclosureMenu label="Holidays">
        <a href="/h/">Holiday link</a>
      </DisclosureMenu>
      <button type="button">Outside</button>
    </MenuGroup>
  );
}

const trigger = (name: string) => screen.getByRole("button", { name });
const expanded = (name: string) => trigger(name).getAttribute("aria-expanded");
const flushFrame = () => act(() => new Promise((r) => setTimeout(r, 30)));

describe("DisclosureMenu (click/keyboard, no hover open)", () => {
  it("starts closed and wires aria-expanded / aria-controls to a hidden panel", () => {
    render(<Menus />);
    expect(expanded("Stores")).toBe("false");
    const panel = document.getElementById(trigger("Stores").getAttribute("aria-controls")!)!;
    expect(panel.hidden).toBe(true);
    expect(screen.queryByRole("link", { name: "First" })).toBeNull();
  });

  it("does not open on hover", () => {
    render(<Menus />);
    fireEvent.mouseEnter(trigger("Stores"));
    fireEvent.mouseOver(trigger("Stores"));
    fireEvent.pointerEnter(trigger("Stores"));
    expect(expanded("Stores")).toBe("false");
  });

  it("opens on click and closes on a second click", () => {
    render(<Menus />);
    fireEvent.click(trigger("Stores"));
    expect(expanded("Stores")).toBe("true");
    expect(screen.getByRole("link", { name: "First" })).toBeTruthy();
    fireEvent.click(trigger("Stores"));
    expect(expanded("Stores")).toBe("false");
  });

  it("keeps only one menu in a group open", () => {
    render(<Menus />);
    fireEvent.click(trigger("Stores"));
    fireEvent.click(trigger("Holidays"));
    expect(expanded("Stores")).toBe("false");
    expect(expanded("Holidays")).toBe("true");
  });

  it("ArrowDown on the trigger opens and focuses the first item; arrows, Home and End move and wrap", async () => {
    render(<Menus />);
    fireEvent.keyDown(trigger("Stores"), { key: "ArrowDown" });
    await flushFrame();
    const link = (name: string) => screen.getByRole("link", { name });
    expect(document.activeElement).toBe(link("First"));
    fireEvent.keyDown(link("First"), { key: "ArrowDown" });
    expect(document.activeElement).toBe(link("Second"));
    fireEvent.keyDown(link("Second"), { key: "End" });
    expect(document.activeElement).toBe(link("Third"));
    fireEvent.keyDown(link("Third"), { key: "ArrowDown" });
    expect(document.activeElement).toBe(link("First"));
    fireEvent.keyDown(link("First"), { key: "ArrowUp" });
    expect(document.activeElement).toBe(link("Third"));
    fireEvent.keyDown(link("Third"), { key: "Home" });
    expect(document.activeElement).toBe(link("First"));
  });

  it("Esc inside the panel closes it and returns focus to the trigger", async () => {
    render(<Menus />);
    fireEvent.keyDown(trigger("Stores"), { key: "ArrowDown" });
    await flushFrame();
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(expanded("Stores")).toBe("false");
    expect(document.activeElement).toBe(trigger("Stores"));
  });

  it("Esc on the trigger closes an open menu", () => {
    render(<Menus />);
    fireEvent.click(trigger("Stores"));
    fireEvent.keyDown(trigger("Stores"), { key: "Escape" });
    expect(expanded("Stores")).toBe("false");
  });

  it("closes on a pointer press outside", () => {
    render(<Menus />);
    fireEvent.click(trigger("Stores"));
    fireEvent.pointerDown(screen.getByRole("button", { name: "Outside" }));
    expect(expanded("Stores")).toBe("false");
  });

  it("closes when focus leaves the menu", () => {
    render(<Menus />);
    fireEvent.click(trigger("Stores"));
    fireEvent.blur(trigger("Stores"), { relatedTarget: screen.getByRole("button", { name: "Outside" }) });
    expect(expanded("Stores")).toBe("false");
  });

  it("closes when a link in the panel is followed", () => {
    render(<Menus />);
    fireEvent.click(trigger("Stores"));
    fireEvent.click(screen.getByRole("link", { name: "Second" }));
    expect(expanded("Stores")).toBe("false");
  });

  it("closes when the route changes", () => {
    const { rerender } = render(<Menus />);
    fireEvent.click(trigger("Stores"));
    navigationState.pathname = "/elsewhere/";
    rerender(<Menus />);
    expect(expanded("Stores")).toBe("false");
  });
});
