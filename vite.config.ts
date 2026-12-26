import solid from "@solidjs/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

import { appFilesPlugin } from "./vite/app-files.ts";
import { devCatalogPlugin } from "./vite/dev-catalog.ts";

export default defineConfig({
  base: process.env.BASE_PATH ?? "/",
  plugins: [
    solid({ start: true, diagnostics: true }),
    tailwindcss(),
    appFilesPlugin(),
    devCatalogPlugin(),
  ],
  resolve: { tsconfigPaths: true },
  // Bundled apart from @ui-sdk/solid it would exist twice, and its components throw.
  // The tests import the diagnostics late: found only then, they would reload the page.
  optimizeDeps: {
    exclude: ["@ui-sdk/core"],
    include: ["@solidjs/diagnostics"],
  },
  server: { port: 3000 },
  build: {
    target: "esnext",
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
        },
      },
      {
        extends: true,
        test: {
          name: "components",
          include: ["src/**/*.test.tsx"],
          setupFiles: ["test/temporal.ts", "test/setup.ts"],
          // As long as Playwright's: WebKit may take a second for one picture on a busy machine.
          expect: { poll: { timeout: 5000 } },
          browser: {
            enabled: true,
            headless: true,
            screenshotFailures: false,
            provider: playwright(),
            instances: [
              { browser: "chromium" },
              { browser: "webkit" },
              { browser: "firefox" },
            ],
          },
        },
      },
    ],
  },
});
