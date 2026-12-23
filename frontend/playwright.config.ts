/**
 * playwright.config.ts: page tests (tests/pages) in a real Chrome, against the
 * production build with made-up API answers. Run with: npm run test:pages
 *
 * It uses the Chrome already installed (on this PC and on GitHub's machines), so
 * nothing else is downloaded.
 */

import { defineConfig } from "@playwright/test"

const PORT = 3200

export default defineConfig({
  testDir: "tests/pages",
  timeout: 30_000,
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: "chrome",
    timezoneId: "Asia/Kolkata",
    locale: "en-IN",
    trace: "retain-on-failure",
  },
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/icon.svg`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
})
