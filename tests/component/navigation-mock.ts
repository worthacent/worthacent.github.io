import { vi } from "vitest";

/** Shared state for the next/navigation mock in setup.ts. */
export const routerPush = vi.fn();
export const navigationState = { pathname: "/" };
