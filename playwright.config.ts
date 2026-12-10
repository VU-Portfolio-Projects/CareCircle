import { defineConfig, devices } from "@playwright/test";

/*
 * Browser tests run against the production build: `npm run build`, then
 * Playwright starts `next start` on port 3610, which reads
 * .env.production.local (the local Docker database, and DEMO_NOW pinned to
 * 11:00 am in Kochi so every run sees the same day). Set E2E_BASE_URL to run
 * the suite against a deployment instead (tests that need the pinned clock are skipped there).
 */
const external = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  retries: external ? 1 : 0,
  reporter: [["list"]],
  // Tests tagged @pinned-clock expect 11:00 am in Kochi (DEMO_NOW); a live site runs on the real clock.
  grepInvert: external ? /@pinned-clock/ : undefined,
  use: { baseURL: external ?? "http://localhost:3610", trace: "retain-on-failure" },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"], viewport: { width: 360, height: 780 } }, testIgnore: /screenshots/ },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 960 } }, testIgnore: /screenshots/ },
    { name: "screenshots", testMatch: /screenshots/, use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: external ? undefined : { command: "npm run start", url: "http://localhost:3610/api/health", reuseExistingServer: true, timeout: 60_000 },
});
