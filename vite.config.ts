import solid from "@solidjs/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { playwright } from "@vitest/browser-playwright";
import {
  defineConfig,
  type TestProjectInlineConfiguration,
} from "vitest/config";
import type { BrowserInstanceOption } from "vitest/node";

import { appFilesPlugin } from "./vite/app-files.ts";
import { devCatalogPlugin } from "./vite/dev-catalog.ts";

/** Those with a higher `groupOrder` run later: only so may their number of workers be another. */
const components = (
  groupOrder: number,
  ...instances: BrowserInstanceOption[]
): TestProjectInlineConfiguration => ({
  extends: true,
  test: {
    name: groupOrder ? "components, later" : "components",
    include: ["src/**/*.test.tsx"],
    setupFiles: ["test/temporal.ts", "test/setup.ts"],
    sequence: { groupOrder },
    // As long as Playwright's: WebKit may take a second for one picture on a busy machine.
    expect: { poll: { timeout: 5000 } },
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      provider: playwright({ contextOptions: { reducedMotion: "reduce" } }),
      instances: instances.map((one) => ({
        ...one,
        name: `components (${one.browser})`,
      })),
    },
  },
});

export default defineConfig({
  base: process.env.BASE_PATH ?? "/",
  plugins: [
    solid({ start: true, diagnostics: true }),
    tailwindcss(),
    appFilesPlugin(),
    devCatalogPlugin(),
  ],
  resolve: { tsconfigPaths: true },
  // Bundled only in part, @ui-sdk/core would exist twice, and the components throw.
  // The tests import the diagnostics late: found only then, they would reload the page.
  optimizeDeps: {
    include: ["@solidjs/diagnostics", "@ui-sdk/core", "@ui-sdk/core/*"],
  },
  server: { port: 3000 },
  build: {
    target: "esnext",
    // Without it the prefixed names go that this Safari needs.
    cssTarget: ["esnext", "safari17.4"],
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "logic",
          environment: "node",
          include: ["{src,scripts,vite}/**/*.test.ts"],
          setupFiles: ["test/temporal.ts"],
        },
      },
      components(0, { browser: "chromium" }, { browser: "webkit" }),
      // The pages of one Firefox take turns at every click: many at once run into their time limits.
      components(1, { browser: "firefox", maxWorkers: 2 }),
    ],
  },
});
