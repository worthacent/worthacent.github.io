/**
 * Component-test environment (jsdom).
 * - next/navigation is mocked: components only need a router and a pathname.
 * - jsdom has no <dialog> showModal/close: a minimal polyfill toggles `open`.
 *   The browser's real focus trapping and inertness are covered by the Playwright tests.
 */
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { navigationState, routerPush } from "./navigation-mock";

// Mirror next.config.ts trailingSlash: true (next build sets this for the real app).
process.env.__NEXT_TRAILING_SLASH = "true";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: routerPush, replace: vi.fn(), prefetch: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
  usePathname: () => navigationState.pathname,
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

const proto = HTMLDialogElement.prototype;
if (typeof proto.showModal !== "function") {
  proto.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  proto.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
}

afterEach(() => {
  cleanup();
  routerPush.mockReset();
  navigationState.pathname = "/";
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
