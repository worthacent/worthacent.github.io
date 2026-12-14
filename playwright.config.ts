import { defineConfig } from "@playwright/test";

/**
 * Browser tests (Phase 2). Uses the installed Microsoft Edge (Chromium):
 * no Playwright browser download is needed.
 * - "dev": `next dev` on :3100, the only mode that serves the component showcase.
 * - "prod": `next start` on :3200 against the last `next build` (run `npm run build` first).
 * Neither suite reads or writes the database: the showcase uses labelled sample data,
 * and production pages currently render no data.
 */
const channel = process.env.PW_CHANNEL ?? "msedge";

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["json", { outputFile: "test-results/e2e/results.json" }]],
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: { channel, trace: "off", screenshot: "only-on-failure" },
  projects: [
    { name: "dev", testMatch: /dev\/.*\.spec\.ts/, use: { baseURL: "http://localhost:3100" } },
    { name: "prod", testMatch: /prod\/.*\.spec\.ts/, use: { baseURL: "http://localhost:3200" } },
  ],
  webServer: [
    {
      command: "npx next dev --port 3100",
      url: "http://localhost:3100/",
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: "npx next start --port 3200",
      url: "http://localhost:3200/",
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
