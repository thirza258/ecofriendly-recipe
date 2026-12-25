import { defineConfig } from "@playwright/test";

const CI = Boolean(process.env.CI);

/** A production build of the game on a port of its own. */
const edition = (outDir: string, port: number, api: string) => ({
  url: `http://127.0.0.1:${port}`,
  command: `npx vite build --outDir ${outDir} --emptyOutDir --logLevel warn && npx vite preview --outDir ${outDir} --port ${port} --strictPort --host 127.0.0.1`,
  env: { VITE_API_URL: api },
  reuseExistingServer: false,
  timeout: 120_000,
});
const game = edition("node_modules/.cache/e2e-build", 4319, "off");
// Accounts need a server. The tests answer in its place, so nothing listens at this address.
const cloud = edition("node_modules/.cache/e2e-build-cloud", 4320, "/cloud");

/**
 * End-to-end tests against the production build. Only the account tests have
 * cloud saves switched on.
 *
 * They use an installed Chrome. Without one, run `npx playwright install chromium`
 * once and set E2E_BROWSER=chromium.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: "*.e2e.ts",
  fullyParallel: true,
  forbidOnly: CI,
  // Each worker is a browser of its own; more of them slow down a computer that is short of memory.
  workers: 2,
  // Generous, so that a busy computer does not look like a broken game.
  timeout: 120_000,
  expect: { timeout: 20_000 },
  reporter: CI ? [["list"], ["html", { open: "never" }]] : "list",
  projects: [
    { name: "game", testIgnore: "account.e2e.ts", use: { baseURL: game.url } },
    { name: "accounts", testMatch: "account.e2e.ts", use: { baseURL: cloud.url } },
  ],
  use: {
    channel: process.env.E2E_BROWSER ?? "chrome",
    viewport: { width: 1440, height: 900 },
    locale: "en-US",
    actionTimeout: 20_000,
    trace: "retain-on-failure",
  },
  webServer: [game, cloud],
});
