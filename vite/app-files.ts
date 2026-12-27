import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build, type Plugin } from "vite";

import type { AppFiles } from "../worker/files";
import { LICENCES, licencesPlugin } from "./licences.ts";

/** What is for installing, for the preview of a link or for whoever looks for mistakes, but not for the app */
const NOT_ASKED_FOR =
  /\.(map|html)$|^(sw\.js|logo\.svg|apple-touch-icon\.png|(og|icon)-?[\w-]*\.png)$/;
/** Signs beyond these (Cyrillic, Vietnamese …) are shown in a font of the device while offline. */
const FONTS = /geist-(mono-)?(latin|extra)-wght-/;

export const isKept = (file: string) =>
  !NOT_ASKED_FOR.test(file) &&
  !LICENCES.includes(file) &&
  (!file.endsWith(".woff2") || FONTS.test(file));

/** The files below a folder, as "assets/x.js" */
const filesIn = (folder: string) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map(({ parentPath, name }) =>
      path.relative(folder, path.join(parentPath, name)),
    )
    .toSorted();

/** What the app in `folder` consists of; the page tells what the first picture needs. */
export function appFiles(folder: string, base: string): AppFiles {
  const read = (file: string) => readFileSync(path.join(folder, file));
  const html = read("index.html").toString();
  const named = [
    ...html.matchAll(/(?:src|href|data-temporal)="([^"]*\/assets\/[^"]+)"/g),
  ].map(([, address]) => address);
  const [, script] = /<script type="module"[^>]* src="([^"]+)"/.exec(html)!;
  const kept = filesIn(folder).filter(isKept);
  const version = createHash("sha256").update(html);
  for (const file of kept) version.update(file).update(read(file));
  const pages = [base, `${base}s/`];
  return {
    version: version.digest("hex").slice(0, 12),
    pages,
    script,
    first: [...pages, ...named],
    rest: kept.map((file) => base + file).filter((it) => !named.includes(it)),
  };
}

/**
 * The browser paints nothing until the app's script has run. Else it paints an empty page first, which takes
 * WebKit 15 of the 80 ms to the first picture.
 */
function paintedOnce(html: string) {
  const script = '<script type="module"';
  if (html.split(script).length !== 2) throw new Error("Which script?");
  return html.replace(script, `${script} blocking="render"`);
}

/**
 * After the bundles: the page at `/s/`, the skill's ZIP, and the service worker with the list of all files.
 * The files that only the pages name (fonts, `Temporal`) come out of the build that renders them, which
 * nobody needs afterwards.
 */
const lastFilesPlugin = (): Plugin => ({
  name: "app-files",
  apply: "build",
  config: () => ({
    environments: {
      ssr: { build: { emitAssets: true, copyPublicDir: false } },
    },
  }),
  buildApp: {
    order: "post",
    async handler({ config: { root, base, environments } }) {
      const client = path.resolve(root, environments.client.build.outDir);
      const server = path.resolve(root, environments.ssr.build.outDir);
      const inClient = (file: string) => path.join(client, file);
      cpSync(path.join(server, "assets"), inClient("assets"), {
        recursive: true,
      });
      const { handleRequest } = await import(
        pathToFileURL(path.join(server, "server.js")).href
      );
      const page: Response = await handleRequest(
        new Request(`http://localhost${base}s/`),
      );
      mkdirSync(inClient("s"), { recursive: true });
      writeFileSync(inClient("s/index.html"), await page.text());
      for (const file of ["index.html", "s/index.html"])
        writeFileSync(
          inClient(file),
          paintedOnce(readFileSync(inClient(file), "utf8")),
        );
      rmSync(server, { recursive: true, force: true });
      execFileSync(
        "bun",
        ["scripts/skill-zip.ts", inClient("zeiteisen-generator.zip")],
        { cwd: root, stdio: "inherit" },
      );
      await build({
        configFile: false,
        root,
        publicDir: false,
        logLevel: "warn",
        define: { APP_FILES: JSON.stringify(appFiles(client, base)) },
        build: {
          outDir: client,
          emptyOutDir: false,
          lib: {
            entry: "worker/worker.ts",
            formats: ["iife"],
            name: "worker",
            fileName: () => "sw.js",
          },
        },
      });
    },
  },
});

export const appFilesPlugin = () => [licencesPlugin(), lastFilesPlugin()];
