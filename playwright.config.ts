import { defineConfig, type ViewportSize } from "@playwright/test";

const PORT = 4171;
const DESKTOP: ViewportSize = { width: 1440, height: 900 };
const PHONE: ViewportSize = { width: 390, height: 844 };

const PHONE_ONLY = "**/phone.spec.ts";
const DESKTOP_ONLY = "**/desktop*.spec.ts";
const SETS_ITS_OWN_SIZES = "**/sizes.spec.ts";

// Chromium only: WebKit has not been run with these tests
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    trace: "on-first-retry",
    // Takes half the time; phone.spec.ts and sizes.spec.ts keep the motion
    contextOptions: { reducedMotion: "reduce" },
    // Else every test fetches the whole app a second time, for offline use
    serviceWorkers: "block",
  },
  webServer: {
    // The lock is still held for a moment after a run, the next one would find no server
    command: `npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort --bypass-lock`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: "desktop", use: { viewport: DESKTOP }, testIgnore: [PHONE_ONLY, SETS_ITS_OWN_SIZES] },
    {
      name: "phone",
      use: { viewport: PHONE, isMobile: true, hasTouch: true },
      testIgnore: [DESKTOP_ONLY, SETS_ITS_OWN_SIZES],
    },
    { name: "sizes", testMatch: SETS_ITS_OWN_SIZES },
  ],
});
