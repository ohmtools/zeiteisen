import {
  defineConfig,
  type PlaywrightTestProject,
  type ViewportSize,
} from "@playwright/test";

// OLD=1: the same tests against the React version, which shows that they describe it.
const PORT = Number(process.env.PORT ?? (process.env.OLD ? 4403 : 4173));
const DESKTOP: ViewportSize = { width: 1440, height: 900 };
const PHONE: ViewportSize = { width: 390, height: 844 };

// The name of a file says where its tests run: `<area>.once.spec.ts` holds what neither a browser
// nor a device changes, `<area>.sizes.spec.ts` sets its own sizes.
const DEVICES: PlaywrightTestProject[] = [
  {
    name: "desktop",
    use: { viewport: DESKTOP },
    testIgnore: "**/*.{once,phone,sizes}.spec.ts",
  },
  {
    name: "phone",
    use: { viewport: PHONE, hasTouch: true },
    testIgnore: "**/*.{once,desktop,sizes}.spec.ts",
  },
  { name: "sizes", testMatch: "**/*.sizes.spec.ts" },
];

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    trace: "on-first-retry",
    // Else every test fetches the whole app a second time, for offline use
    serviceWorkers: "block",
  },
  webServer: process.env.OLD
    ? undefined
    : {
        command: `bun run serve --host 127.0.0.1 --port ${PORT} --strictPort`,
        url: `http://127.0.0.1:${PORT}`,
        reuseExistingServer: !process.env.CI,
      },
  projects: [
    {
      name: "once",
      use: { viewport: DESKTOP },
      testMatch: "**/*.once.spec.ts",
    },
    ...(["chromium", "webkit", "firefox"] as const).flatMap((browserName) =>
      DEVICES.map((device) => ({
        ...device,
        name: `${browserName}-${device.name}`,
        use: {
          browserName,
          ...device.use,
          // In Firefox it leaves out the pointer events of a mouse and hangs when turned.
          isMobile: device.name === "phone" && browserName !== "firefox",
        },
      })),
    ),
  ],
});
