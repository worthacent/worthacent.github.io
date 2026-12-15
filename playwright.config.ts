import { defineConfig } from "@playwright/test";

/**
 * Browser tests (Phases 2 and 3). Uses the installed Microsoft Edge (Chromium):
 * no Playwright browser download is needed.
 * - "dev": `next dev` on :3100, the only mode that serves the showcase and the homepage preview.
 * - "prod": `next start` on :3200 against the last `next build` (run `npm run build` first).
 * Neither suite writes to the database. The showcase and /dev/home/ use labelled sample data,
 * and the production homepage only READS the database (its sections stay hidden while it holds no content).
 */
const channel = process.env.PW_CHANNEL ?? "msedge";
/**
 * Next.js allows one `next dev` per build folder. The tests' dev server uses
 * its own folder (.next-e2e, see next.config.ts), so it never conflicts with a
 * `next dev` the owner is running for manual review.
 */
const devURL = process.env.PW_DEV_URL ?? "http://localhost:3100";
/**
 * PW_DEV_URL (optional): run the dev tests against an already running `next dev`
 * that holds the .next-e2e folder (e.g. the review server on :3001) instead of
 * starting a second one, which the shared build-folder lock would refuse.
 */
const ownDevServer = !process.env.PW_DEV_URL;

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
    { name: "dev", testMatch: /dev\/.*\.spec\.ts/, use: { baseURL: devURL } },
    { name: "prod", testMatch: /prod\/.*\.spec\.ts/, use: { baseURL: "http://localhost:3200" } },
  ],
  webServer: [
    ...(ownDevServer ? [{
      command: "npx next dev --port 3100",
      url: "http://localhost:3100/",
      env: { NEXT_DEV_DIST_DIR: ".next-e2e" },
      reuseExistingServer: false,
      timeout: 180_000,
    }] : []),
    {
      command: "npx next start --port 3200",
      url: "http://localhost:3200/",
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
