import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** Paths use an uppercase drive letter on Windows; see scripts/vitest.mjs for why. */
const normalizeDrive = (p: string) => p.replace(/^([a-z]):/, (_m, d: string) => `${d.toUpperCase()}:`);
const fromHere = (rel: string) => normalizeDrive(fileURLToPath(new URL(rel, import.meta.url)));

export default defineConfig({
  root: fromHere("."),
  resolve: {
    alias: {
      "@": fromHere("./src"),
      // `server-only` throws outside React Server Components. Tests run server code directly.
      "server-only": fromHere("./tests/support/empty-module.ts"),
    },
  },
  test: {
    environment: "node",
    projects: [
      {
        extends: true,
        test: { name: "unit", include: ["tests/unit/**/*.test.ts"] },
      },
      {
        extends: true,
        test: {
          name: "component",
          include: ["tests/component/**/*.test.tsx"],
          environment: "jsdom",
          setupFiles: ["tests/component/setup.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          setupFiles: ["tests/integration/setup.ts"],
          // One shared test database: run files serially to avoid cross-test interference.
          fileParallelism: false,
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
