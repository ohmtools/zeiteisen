import fs from "node:fs";
import path from "node:path";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { paraglideVitePlugin } from "@inlang/paraglide-js";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig, type Plugin } from "vite";

// Dev server only: a deployed app has its own catalog beside `dist/`.
const CATALOG_DIR = "srv/catalog";

function devCatalog(): Plugin {
  return {
    name: "dev-catalog",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/catalog", (request, response, next) => {
        const url = decodeURIComponent((request.url ?? "/").split("?")[0]);
        const file = path.resolve(
          import.meta.dirname,
          CATALOG_DIR,
          "." + path.posix.normalize(url),
        );
        if (!file.startsWith(path.resolve(import.meta.dirname, CATALOG_DIR))) return next();
        fs.readFile(file, (error, data) => {
          if (error) {
            response.statusCode = 404;
            response.end("not found");
            return;
          }
          response.setHeader("Content-Type", "application/json; charset=utf-8");
          response.setHeader("Cache-Control", "no-cache");
          response.end(data);
        });
      });
    },
  };
}

// German only, as in `index.html`: a URL has one card, whatever the viewer's
// language (user decision).
const SHARE_CARD: Record<string, string> = {
  "og:title": "Stundenplan geteilt · Zeiteisen",
  "og:description": "Öffnen, um die Gruppen anzusehen",
  "og:image:alt": "Zeiteisen: ein geteilter Stundenplan",
  description: "Öffnen, um die Gruppen anzusehen",
};

// Share links open on `/s/`, whose link preview says so. One of the shared
// timetable is impossible: it is in the fragment, which no server or crawler
// ever sees. The dev server answers `/s/` with `index.html` by itself.
function shareCard(): Plugin {
  let site = "";
  return {
    name: "og-share",
    apply: "build",
    enforce: "post",
    configResolved(config) {
      site = config.env.VITE_SITE_URL ?? "";
      if (!site) config.logger.warn("VITE_SITE_URL is empty: link previews get no image.");
    },
    transformIndexHtml: {
      order: "pre",
      // Vite leaves the placeholder as it stands when the variable is not set.
      handler: (html) => html.replaceAll("%VITE_SITE_URL%", site),
    },
    generateBundle(_, bundle) {
      const page = bundle["index.html"];
      if (page?.type !== "asset") return this.error("og-share: no index.html in the bundle");
      let html = String(page.source);
      const swaps = {
        ...SHARE_CARD,
        "og:url": `${site}/s/`,
        "og:image": `${site}/og-share.png`,
      };
      for (const [key, content] of Object.entries(swaps)) {
        const tag = new RegExp(`(<meta\\s+(?:property|name)="${key}"\\s+content=")[^"]*(")`);
        if (!tag.test(html)) return this.error(`og-share: no <meta ${key}> in index.html`);
        html = html.replace(tag, (_, open: string, close: string) => open + content + close);
      }
      this.emitFile({ type: "asset", fileName: "s/index.html", source: html });
    },
  };
}

const APP_VERSION: string = JSON.parse(
  fs.readFileSync(path.resolve(import.meta.dirname, "package.json"), "utf8"),
).version;

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
  },
  plugins: [
    devCatalog(),
    shareCard(),
    react(),
    tailwindcss(),
    babel({ presets: [reactCompilerPreset()] }),
    paraglideVitePlugin({
      project: "./project.inlang",
      outdir: "./generated/paraglide",
      emitTsDeclarations: true,
      // `npm run messages` compiles with the default one, the cookie first:
      // restart a running dev server after it.
      strategy: ["localStorage", "preferredLanguage", "baseLocale"],
    }),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["favicon.svg"],
      // `globIgnores` does not reach the manifest's icons.
      includeManifestIcons: false,
      workbox: {
        importScripts: ["sw-launch.js", "sw-refill.js"],
        globPatterns: ["**/*.{js,css,html,svg,png,woff2,zip}"],
        // Geist's other scripts: German and English never load them. The images
        // are for crawlers or read at install.
        globIgnores: [
          "**/geist-{cyrillic,cyrillic-ext,vietnamese}-*.woff2",
          "**/geist-mono-{cyrillic,cyrillic-ext,vietnamese,symbols2}-*.woff2",
          "og.png",
          // Kept by the service worker itself, as its imported scripts.
          "sw-launch.js",
          "sw-refill.js",
          "og-share.png",
          "apple-touch-icon.png",
          "icon-*.png",
          "logo.svg",
        ],
        // Opened in the browser, a catalog file is the file, not the app.
        navigateFallbackDenylist: [/\/catalog\//],
        // No part of the build, so not precached. Without an answer after 5 s
        // (dead Wi-Fi, captive portal) the cached copy serves.
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes("/catalog/"),
            handler: "NetworkFirst",
            options: {
              // `dropCatalogResponses` deletes it by this name.
              cacheName: "catalog",
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 180 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      manifest: {
        name: "Zeiteisen",
        short_name: "Zeiteisen",
        description: "Personal university timetable builder.",
        theme_color: "#000000",
        background_color: "#000000",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "favicon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
          { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          {
            src: "icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
          {
            src: "icon-monochrome-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "monochrome",
          },
        ],
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        // No catch-all `vendor` group: it would pull `ics`, `react-day-picker`
        // and the dialogs into the first load.
        codeSplitting: {
          groups: [{ name: "react", test: /node_modules[/\\](react|react-dom|scheduler)[/\\]/ }],
        },
      },
    },
  },
  // Found only through lazy `import()`s, the dep optimizer would re-bundle on
  // first use and reload the page.
  optimizeDeps: {
    include: ["zod/mini", "zod/locales"],
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
      "@paraglide": path.resolve(import.meta.dirname, "./generated/paraglide"),
    },
  },
});
