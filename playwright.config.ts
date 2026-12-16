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
const devURL = process.env.PW_DEV_URL ?? "http://127.0.0.1:3100";
/**
 * PW_DEV_URL (optional): run the dev tests against an already running `next dev`
 * that holds the .next-e2e folder (e.g. the review server on :3001) instead of
 * starting a second one, which the shared build-folder lock would refuse.
 */
const ownDevServer = !process.env.PW_DEV_URL;
/**
 * Phase 7 account tests (D-071) run ONLY against a separately started dev
 * server bound to 127.0.0.1 whose database is the isolated worthacent_e2e_test
 * (seeded by scripts/e2e-accounts-seed.ts), with EMAIL_TRANSPORT=outbox. They
 * register, submit and moderate, so they never run against worthacent_dev.
 */
const accountsURL = process.env.PW_ACCOUNTS_URL;
/** PW_NO_PROD_SERVER=1: do not start `next start` (when running only the dev or accounts project). */
const prodServer = process.env.PW_NO_PROD_SERVER !== "1";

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
    ...(accountsURL ? [{ name: "accounts", testMatch: /accounts\/.*\.spec\.ts/, use: { baseURL: accountsURL } }] : []),
  ],
  webServer: [
    ...(ownDevServer ? [{
      // Loopback only: .env.local enables the development email outbox (D-071).
      command: "npx next dev --port 3100 --hostname 127.0.0.1",
      url: "http://127.0.0.1:3100/",
      env: { NEXT_DEV_DIST_DIR: ".next-e2e" },
      reuseExistingServer: false,
      timeout: 180_000,
    }] : []),
    ...(prodServer ? [{
      command: "npx next start --port 3200",
      url: "http://localhost:3200/",
      reuseExistingServer: false,
      timeout: 120_000,
    }] : []),
  ],
});
