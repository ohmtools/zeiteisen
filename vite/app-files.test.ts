import { createHash } from "node:crypto";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";

import { HEAD_SCRIPT } from "../src/head-script";
import { appFiles } from "./app-files";

const folder = mkdtempSync(path.join(tmpdir(), "zeiteisen-files-"));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const PAGE = `<script data-temporal="/assets/temporal-1.js">x</script>
<link rel="preload" href="/assets/geist-latin-wght-normal-1.woff2" as="font">
<link rel="icon" href="/favicon.svg"><meta content="/og.png">
<link rel="stylesheet" href="/assets/app-1.css"><script type="module" blocking="render" src="/assets/app-1.js"></script>`;

function write(files: Record<string, string>) {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
    writeFileSync(path.join(folder, file), text);
  }
}

test("the worker keeps every file that the app can ask for, and no other", () => {
  write({
    "index.html": PAGE,
    "s/index.html": PAGE,
    "assets/app-1.js": "",
    "assets/app-1.js.map": "",
    "assets/app-1.css": "",
    "assets/Later-1.js": "",
    "assets/temporal-1.js": "",
    "assets/geist-latin-wght-normal-1.woff2": "",
    "assets/geist-mono-extra-wght-normal-1.woff2": "",
    "assets/geist-cyrillic-wght-normal-1.woff2": "",
    "favicon.svg": "",
    "manifest.webmanifest": "",
    "zeiteisen-generator.zip": "",
    "og.png": "",
    "og-share.png": "",
    "icon-192.png": "",
    "icon-maskable-512.png": "",
    "apple-touch-icon.png": "",
    "logo.svg": "",
    "licenses.md": "",
    LICENSE: "",
    "sw.js": "",
  });
  const files = appFiles(folder, "/");
  expect(files).toMatchObject({
    pages: ["/", "/s/"],
    script: "/assets/app-1.js",
    first: [
      "/",
      "/s/",
      "/assets/temporal-1.js",
      "/assets/geist-latin-wght-normal-1.woff2",
      "/assets/app-1.css",
      "/assets/app-1.js",
    ],
    rest: [
      "/assets/Later-1.js",
      "/assets/geist-mono-extra-wght-normal-1.woff2",
      "/favicon.svg",
      "/manifest.webmanifest",
      "/zeiteisen-generator.zip",
    ],
  });

  // A file that keeps its name makes another version, too.
  write({ "manifest.webmanifest": "new" });
  expect(appFiles(folder, "/").version).not.toBe(files.version);
});

test("the server allows the script that stands in the page, by its hash", () => {
  const rules = readFileSync(
    path.resolve(import.meta.dirname, "../static-web-server.toml"),
    "utf8",
  );
  const hash = createHash("sha256").update(HEAD_SCRIPT).digest("base64");
  expect(rules).toContain(`script-src 'self' 'sha256-${hash}';`);
});
