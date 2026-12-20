import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export const WIDTHS = [320, 390, 768, 1024, 1440] as const;
/** Phase 2 screenshots stay as committed; later runs write to the current phase folder. */
export const SHOTS = "docs/screenshots/phase3";
export const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** WCAG 2.x A/AA axe scan. Returns violations so the caller can assert and the report can list them. */
export async function axe(page: Page, include?: string) {
  let builder = new AxeBuilder({ page }).withTags(WCAG_TAGS);
  if (include) builder = builder.include(include);
  const result = await builder.analyze();
  return result.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.map((n) => n.target.join(" ")) }));
}

/** Best-practice rules (not WCAG requirements), reported separately. */
export async function axeBestPractice(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(["best-practice"]).analyze();
  return result.violations.map((v) => ({ id: v.id, impact: v.impact, count: v.nodes.length }));
}

/**
 * Waits until React has hydrated the element. Acting earlier (especially taking a screenshot,
 * which makes Playwright set an inline caret-color on inputs) causes hydration-mismatch
 * warnings in development (TESTING_REPORT Phase 2, hydration investigation).
 */
export async function waitForHydration(page: Page, selector = "h1, input, button") {
  // Client components can hydrate after server-rendered content, so every matching element must have a React fiber.
  await page.waitForFunction((sel) => {
    const els = Array.from(document.querySelectorAll(sel));
    return els.length > 0 && els.every((el) => Object.keys(el).some((k) => k.startsWith("__reactFiber")));
  }, selector);
}

export async function expectNoHorizontalOverflow(page: Page) {
  const { scroll, width } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: document.documentElement.clientWidth,
  }));
  expect(scroll, `page is ${scroll}px wide in a ${width}px viewport`).toBeLessThanOrEqual(width);
}

/** Visible interactive elements in `scope` smaller than `min` px in either dimension. */
export async function smallTargets(page: Page, scope: string, min: number) {
  return page.evaluate(
    ({ scope, min }) => {
      const out: string[] = [];
      for (const root of Array.from(document.querySelectorAll(scope))) {
        for (const el of Array.from(root.querySelectorAll<HTMLElement>("a[href], button, input, [role=tab], [role=option]"))) {
          // A checkbox or radio inside its <label> is activated by the whole label: that is its target.
          const wrapping = el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio") ? el.closest("label") : null;
          const r = (wrapping ?? el).getBoundingClientRect();
          const style = getComputedStyle(el);
          if (r.width === 0 || r.height === 0 || style.visibility === "hidden") continue;
          if (el.closest(".sr-only") || el.classList.contains("sr-only")) continue;
          // Inline text links inside a sentence are exempt (WCAG 2.5.8 "inline" exception).
          if (el.tagName === "A" && el.closest("p")) continue;
          if (r.width < min || r.height < min) out.push(`${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
        }
      }
      return out;
    },
    { scope, min },
  );
}
