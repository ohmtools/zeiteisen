import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { expect, test, WITHOUT_MOTION } from "./app";
import { BEI3, profile } from "./data";
import { headersOf, Site } from "./start";

// The container's configuration: `static-web-server.toml` and `container-start.sh`.

test.use(WITHOUT_MOTION);

test("the app breaks none of the rules that its server sets", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  const violations: string[] = [];
  await page.exposeFunction("report", (text: string) => violations.push(text));
  await page.addInitScript(() =>
    document.addEventListener("securitypolicyviolation", (event) =>
      (window as unknown as { report: (text: string) => void }).report(
        `${event.violatedDirective} ${event.blockedURI} ${event.sourceFile}`,
      ),
    ),
  );
  await site.remember(page.context(), {
    profiles: [profile("Plan A", [BEI3])],
    notes: "# Mathe\n- [ ] Blatt 3 https://example.org/",
  });
  await page.goto(site.url);
  await app.block("PHY SU").click();
  await expect(app.dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await app.button(/KW 43/).click();
  await expect(page.getByRole("grid")).toBeVisible();
  await page.keyboard.press("Escape");
  await app.button("Gruppen").click();
  await app.button("Fach hinzufügen").click();
  await expect(app.dialog.getByRole("textbox").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await app.openSettings("Sicherung");
  await app.download(app.button("Sicherung speichern"));
  await page.keyboard.press("Escape");
  await app.button("Notizen").click();
  await expect(page.getByRole("checkbox", { name: "Blatt 3" })).toBeVisible();
  await page.reload();
  await expect(app.block("PHY SU")).toBeVisible();
  expect(violations).toEqual([]);
});

test("what a browser may keep, and what it has to ask for", async ({
  request,
}) => {
  const cached = (file: string) => headersOf(file)["Cache-Control"];
  // Asked for every time: the server says "unchanged" to whatever is not newer, and an older
  // version put back would never arrive.
  expect(cached("/sw.js")).toBe("no-store");
  const worker = await (await request.get("/sw.js")).text();
  const imported = [...worker.matchAll(/importScripts\(([^)]*)\)/g)]
    .flatMap(([, files]) => [...files.matchAll(/["']([^"']+)["']/g)])
    .map(([, file]) => new URL(file, "http://here/").pathname)
    // A name that changes with the content may be kept.
    .filter((file) => !/-[\da-f]{8}\.js$/.test(file));
  for (const file of imported) expect(cached(file), file).toBe("no-store");
  for (const file of [
    "/catalog/index.json",
    "/catalog/timetables/EI/BEI3.timetable",
  ])
    expect(cached(file), file).toBe("no-store");
  // Their names change with their content.
  expect(cached("/assets/index-abc.js")).toBe(
    "public, max-age=31536000, immutable",
  );
  for (const file of ["/", "/s/", "/dark.js", "/manifest.webmanifest"])
    expect(cached(file), file).toBe("no-cache");
});

test("nobody else frames the app, reads its addresses or runs scripts in it", () => {
  for (const file of ["/", "/s/", "/assets/index-abc.js", "/sw.js"]) {
    const headers = headersOf(file);
    expect(headers["Content-Security-Policy"]).toContain("default-src 'self'");
    expect(headers["Content-Security-Policy"]).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers["Content-Security-Policy"]).not.toMatch(
      /script-src[^;]*'unsafe-/,
    );
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
  }
  expect(
    headersOf("/")["Content-Security-Policy"],
    "a catalog at an address of one's own",
  ).toMatch(/connect-src[^;]* https:/);
});

test("no header asks for processes of its own, which a cold start on an iPhone would wait for", () => {
  expect(Object.keys(headersOf("/"))).not.toContain(
    "Cross-Origin-Embedder-Policy",
  );
  expect(Object.keys(headersOf("/"))).not.toContain(
    "Cross-Origin-Opener-Policy",
  );
});

test("the browser knows everything that the headers name", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  const said: string[] = [];
  page.on("console", (message) => said.push(message.text()));
  await page.goto(site.url);
  await expect(app.button("Leeren Stundenplan anlegen")).toBeVisible();
  expect(said.filter((text) => /header|polic/i.test(text))).toEqual([]);
});

test.describe("the start of the container with SITE_URL", () => {
  const PAGE = `<meta property="og:image" content="__SITE_URL__/og.png" /><meta property="og:url" content="__SITE_URL__/" />`;

  function startWith(siteUrl: string | undefined) {
    const root = mkdtempSync(path.join(tmpdir(), "zeiteisen-start-"));
    try {
      const folder = (name: string) => {
        const made = path.join(root, name);
        mkdirSync(made, { recursive: true });
        return made;
      };
      const site = folder("site/s");
      writeFileSync(path.join(site, "index.html"), PAGE);
      writeFileSync(path.join(site, "../index.html"), PAGE);
      const out = folder("out");
      const server = path.join(folder("bin"), "static-web-server");
      writeFileSync(server, '#!/bin/sh\necho "served $*"\n');
      chmodSync(server, 0o755);
      const script = readFileSync(
        path.resolve(import.meta.dirname, "../container-start.sh"),
        "utf8",
      )
        .replaceAll("/opt/zeiteisen/site", path.join(root, "site"))
        .replaceAll("/public/_site", out);
      const { status, stdout, stderr } = spawnSync(
        "sh",
        ["-c", script, "start", "--port", "8080"],
        {
          encoding: "utf8",
          env: {
            PATH: `${path.dirname(server)}:${process.env.PATH}`,
            ...(siteUrl !== undefined && { SITE_URL: siteUrl }),
          },
        },
      );
      const written = (file: string) => {
        try {
          return readFileSync(path.join(out, file), "utf8");
        } catch {
          return null;
        }
      };
      return {
        status,
        stdout,
        stderr,
        pages: [written("index.html"), written("s/index.html")],
      };
    } finally {
      rmSync(root, { recursive: true });
    }
  }

  for (const [given, origin] of [
    ["https://zeiteisen.example.org", "https://zeiteisen.example.org"],
    ["https://zeiteisen.example.org/", "https://zeiteisen.example.org"],
    ["https://zeiteisen.example.org//", "https://zeiteisen.example.org"],
    ["http://[2001:db8::1]:8080", "http://[2001:db8::1]:8080"],
    [
      "https://example.org/a%20b/zeit_1~x",
      "https://example.org/a%20b/zeit_1~x",
    ],
  ])
    test(`${given}: both pages name their picture by it`, () => {
      const { status, stdout, stderr, pages } = startWith(given);
      expect({ status, stderr }).toEqual({ status: 0, stderr: "" });
      expect(stdout).toBe("served --port 8080\n");
      const page = PAGE.replaceAll("__SITE_URL__", origin);
      expect(pages).toEqual([page, page]);
    });

  for (const given of [undefined, ""])
    test(`${given === undefined ? "not set" : "empty"}: it warns and starts, addresses are relative`, () => {
      const { status, stdout, stderr, pages } = startWith(given);
      expect(status).toBe(0);
      expect(stderr).toContain("SITE_URL is empty");
      expect(stdout).toBe("served --port 8080\n");
      expect(pages[0]).toBe(PAGE.replaceAll("__SITE_URL__", ""));
    });

  for (const [given, reason] of [
    ["zeiteisen.example.org", "must start with https://"],
    ["ftp://example.org", "must start with https://"],
    ['https://example.org"><script>', "characters not allowed"],
    ["https://example.org|x", "characters not allowed"],
    ["https://example.org/ä", "characters not allowed"],
    ["https://example.org?a&b", "characters not allowed"],
    ["https://example.org\n", "characters not allowed"],
    ["https://example.org\nhttps://example.net", "characters not allowed"],
    ["https:///", "must start with https://"],
  ])
    test(`${JSON.stringify(given)}: it does not start and says why`, () => {
      const { status, stdout, stderr, pages } = startWith(given);
      expect(status).toBe(1);
      expect(stderr).toContain(reason);
      expect(stdout).toBe("");
      expect(pages).toEqual([null, null]);
    });
});
