import type { Page } from "@playwright/test";

import { expect, test, WITHOUT_MOTION, type App } from "./app";
import {
  BEI3,
  CATALOG,
  profile,
  served,
  SUBJECTS,
  timetable,
  type Stored,
} from "./data";
import { linkTo } from "./data-tools";
import { isKept, NO_ANSWER, Site } from "./start";
import { exportCalendar } from "./time";

test.use({
  ...WITHOUT_MOTION,
  serviceWorkers: "allow",
  expectedErrors: NO_ANSWER,
});

const WAHL = [{ ...SUBJECTS[3], name: "WAHL" }];
const PLAN: Stored = {
  profiles: [
    profile("Plan A", [BEI3]),
    profile("Plan B", [timetable("Wahlfach", WAHL)]),
  ],
  active: "Plan A",
  notes: "Blatt 3",
};

/** One visit, no more */
async function visited(site: Site, page: Page, stored = PLAN) {
  await site.remember(page.context(), stored);
  await page.goto(site.url);
  await isKept(page);
}

const showsPlan = (app: App) => expect(app.block("PHY SU")).toBeVisible();

test("one visit is enough: afterwards the app starts without a network, with all that belongs to it", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  await visited(site, page);
  site.isDown = true;
  await page.reload();
  await showsPlan(app);
  await expect(page.getByText("Blatt 3")).toBeVisible();

  await app.button("Gruppen").click();
  await expect(page.getByRole("heading", { name: "BEI3" })).toBeVisible();
  await app.button("Fach hinzufügen").click();
  await expect(app.dialog.getByRole("textbox").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await app.button(/KW 43/).click();
  await expect(page.getByRole("grid")).toBeVisible();
  await page.keyboard.press("Escape");
  await app.openSettings("Sicherung");
  const backup = await app.download(app.button("Sicherung speichern"));
  expect(JSON.parse(backup.text)).toMatchObject({ notes: "Blatt 3" });
  await page.keyboard.press("Escape");
  const calendar = await exportCalendar(app, "Plan A");
  expect(calendar.text).toMatch(/^BEGIN:VCALENDAR/);
});

test("all of it comes from the app's own store, not from what the browser happens to keep", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  // A page asks for its script and its fonts with an `Origin`, the worker without one.
  site.headers = { "cache-control": "no-store", vary: "Origin" };
  await visited(site, page);
  site.isDown = true;
  await page.reload();
  await showsPlan(app);
  await expect(page.getByText("Blatt 3")).toBeVisible();
  expect(
    await page.evaluate(() =>
      document.fonts.check("16px Geist Variable", "Plan"),
    ),
  ).toBe(true);
});

test("a server that does not know what a font or the manifest is keeps no app from starting offline", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  site.isTypeless = (path) => /\.(woff2|webmanifest|zip)$/.test(path);
  await visited(site, page);
  site.isDown = true;
  await page.reload();
  await showsPlan(app);
});

test("another copy of the app below the same address keeps its files", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  await visited(site, page);
  const names = () => page.evaluate(() => caches.keys());
  const own = (await names()).filter((name) => /precache/.test(name));
  const [others, older] = await page.evaluate(async (own) => {
    const others = own.map((name) => `${name}beta/`);
    const older = own.map((name) =>
      name.replace(/[\da-f]{12}/, "0123456789ab"),
    );
    for (const name of [...others, ...older]) await caches.open(name);
    return [others, older];
  }, own);
  await page.reload();
  await showsPlan(app);
  await expect
    .poll(async () => (await names()).filter((name) => older.includes(name)))
    .toEqual([]);
  expect(await names()).toEqual(expect.arrayContaining([...own, ...others]));
});

test("what else the server has beside the app opens as itself, not as the app", async ({
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  await visited(site, page);
  const picture = await page.goto(`${site.url}og.png`);
  expect(picture!.headers()["content-type"]).toBe("image/png");
  // Another copy of the app, below this one
  site.catalogFolder = "/beta/";
  const body = "<!doctype html><title>Beta</title><p>Beta";
  site.beforeCatalog = { status: 200, type: "text/html", body };
  await page.goto(`${site.url}beta/`);
  await expect(page).toHaveTitle("Beta");
});

test("what was thrown away of the app's own store comes back with the next start", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  await visited(site, page);
  const kept = () =>
    page.evaluate(async () => {
      const files: string[] = [];
      for (const name of await caches.keys())
        if (name.includes("precache"))
          for (const { url } of await (await caches.open(name)).keys())
            files.push(new URL(url).pathname);
      return files.toSorted();
    });
  const all = await kept();
  await page.evaluate(async () => {
    const script = document.querySelector("script[type=module]")!;
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      if (await cache.match("/")) {
        await cache.delete("/");
        await cache.delete(script.getAttribute("src")!);
      } else if (name.includes("precache")) await caches.delete(name);
    }
  });
  expect(await kept()).not.toEqual(all);
  await page.reload();
  await showsPlan(app);
  await expect.poll(kept).toEqual(all);
  site.isDown = true;
  await page.reload();
  await showsPlan(app);
  await app.button("Gruppen").click();
  await expect(page.getByRole("heading", { name: "BEI3" })).toBeVisible();
});

test("a browser that cannot open the app's own store does not keep the app from starting from its server", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  // As browsers do with a full or damaged disk, some time after the app was installed
  site.added = (path) =>
    path === "/sw.js"
      ? `;addEventListener("message", ({ data, ports: [port] }) => {
          if (data !== "break the store") return;
          for (const name of ["open", "match", "keys"])
            CacheStorage.prototype[name] = () =>
              Promise.reject(new DOMException("broken", "UnknownError"));
          port.postMessage("broken");
        });`
      : "";
  await visited(site, page);
  await page.reload();
  await showsPlan(app);
  await page.evaluate(
    () =>
      new Promise((broken) => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = broken;
        const { controller } = navigator.serviceWorker;
        controller!.postMessage("break the store", [port2]);
      }),
  );
  await page.reload().catch(() => {});
  await showsPlan(app);
});

test("a server that never answers does not keep the app from starting", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  await visited(site, page);
  site.hold(() => true);
  await page.goto(site.url, { waitUntil: "commit" });
  await showsPlan(app);
  await expect(
    app.button("Plan A: Profil wechseln und exportieren"),
  ).toBeEnabled();
  site.release();
});

test("a link is opened without a network, whatever a messenger puts into its address", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  await visited(site, page);
  site.isDown = true;
  await page.goto(`${site.url}s/?utm_source=chat${new URL(linkTo(WAHL)).hash}`);
  await expect(
    app.button("Plan B: Profil wechseln und exportieren"),
  ).toBeVisible();
  await expect(page).toHaveURL(site.url);
});

test("every address of the app opens a link at once, also while the server never answers; any other opens the app once there is no network", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  await visited(site, page);
  site.hold(() => true);
  for (const [address, name, subjects] of [
    ["s/", "Plan B", WAHL],
    ["s", "Plan A", SUBJECTS],
    ["s/index.html", "Plan B", WAHL],
    ["index.html", "Plan A", SUBJECTS],
  ] as const) {
    const { hash } = new URL(linkTo([...subjects]));
    await page.goto(`${site.url}${address}${hash}`, { waitUntil: "commit" });
    await expect(
      app.button(`${name}: Profil wechseln und exportieren`),
      address,
    ).toBeVisible({ timeout: 4000 });
  }
  site.release();
  site.isDown = true;
  await page.goto(`${site.url}somewhere`);
  await showsPlan(app);
});

test("the address of a catalog file opens the file, not the app", async ({
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  await visited(site, page);
  const answer = await page.goto(`${site.url}catalog/index.json`);
  expect(await answer!.json()).toMatchObject({ version: 1 });
});

for (const [what, isOwn, isElsewhere] of [
  ["the catalog", false, false],
  ["a catalog of one's own, in whatever folder,", true, false],
  ["a catalog of one's own on another server", true, true],
] as const)
  test(`a timetable of ${what} that was read before can be added without a network`, async ({
    app,
    page,
    baseURL,
  }) => {
    await using site = await Site.start(baseURL!);
    await using elsewhere = await Site.start(baseURL!);
    elsewhere.headers = { "access-control-allow-origin": "*" };
    const server = isElsewhere ? elsewhere : site;
    if (isOwn) server.catalogFolder = "/plaene/";
    const catalogUrl = isOwn ? `${server.url}plaene/` : undefined;
    server.catalog = null;
    await visited(site, page, { ...PLAN, catalogUrl });
    server.catalog = served(CATALOG);
    // The catalog is kept for later once the page belongs to the worker.
    await page.reload();
    await showsPlan(app);
    const pick = async () => {
      await app.button("Gruppen").click();
      await app.button("Stundenpläne hinzufügen").first().click();
      await app.dialog.getByRole("checkbox", { name: "BEI5" }).click();
    };
    await pick();
    await app.button("Hinzufügen", app.dialog).click();
    await expect(page.getByRole("heading", { name: "BEI5" })).toBeVisible();
    await page.evaluate(
      (profiles) => localStorage.setItem("tt.profiles.v1", profiles),
      JSON.stringify(PLAN.profiles),
    );
    site.isDown = elsewhere.isDown = true;
    await page.goto(site.url);
    await showsPlan(app);
    await pick();
    await app.button("Hinzufügen", app.dialog).click();
    await expect(page.getByRole("heading", { name: "BEI5" })).toBeVisible();
  });

/** The worker answers first and keeps the file then. */
const keeps = (page: Page, file: string) =>
  page.evaluate(
    async (file) => !!(await caches.match(`/catalog/${file}`)),
    file,
  );

test("what of the catalog was read last is kept the longest, also if it was read before", async ({
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  await visited(site, page);
  await page.reload();
  const others = Array.from({ length: 250 }, (_, i) => `timetables/${i}.json`);
  const again = "timetables/again.json";
  const files = [again, ...others].map((file): [string, []] => [file, []]);
  site.catalog = Object.fromEntries(files);
  const ask = (files: string[]) =>
    page.evaluate(async (files) => {
      let status = 0;
      for (const file of files) {
        const answer = await fetch(`/catalog/${file}`, { cache: "no-cache" });
        ({ status } = answer);
        await answer.text();
      }
      return status;
    }, files);
  // At most 200 are kept.
  await ask([again, ...others.slice(0, 150), again, ...others.slice(150)]);
  await expect.poll(() => keeps(page, others[249])).toBe(true);
  await expect.poll(() => keeps(page, others[0])).toBe(false);
  site.isDown = true;
  expect(await ask([again])).toBe(200);
});

test("what the catalog has said is still there if the network is lost amid the next answer", async ({
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  await visited(site, page);
  await page.reload();
  const file = "timetables/EI/BEI5.timetable";
  const asked = () =>
    page.evaluate(async (file) => {
      const answer = await fetch(`/catalog/${file}`, { cache: "no-cache" });
      return (await answer.text()).length;
    }, file);
  const read = await asked();
  await expect.poll(() => keeps(page, file)).toBe(true);
  site.isCutOff = (path) => path.endsWith(file);
  await expect(asked()).rejects.toThrow();
  site.isDown = true;
  expect(await asked()).toBe(read);
});

for (const [what, answer] of [
  [
    "a login page",
    { status: 200, type: "text/html", body: "<!doctype html>Login" },
  ],
  ["an error", { status: 502, type: "text/html", body: "Bad Gateway" }],
] as const)
  test(`${what} before the server does not take the place of what the catalog has said`, async ({
    page,
    baseURL,
  }) => {
    await using site = await Site.start(baseURL!);
    await visited(site, page);
    await page.reload();
    const asked = (file: string) =>
      page.evaluate(async (file) => {
        const answer = await fetch(`/catalog/${file}`, { cache: "no-cache" });
        return { status: answer.status, text: await answer.text() };
      }, file);
    const file = "timetables/EI/BEI5.timetable";
    const read = await asked(file);
    expect(read.status).toBe(200);
    await expect.poll(() => keeps(page, file)).toBe(true);
    site.beforeCatalog = answer;
    expect(await asked(file)).toEqual(read);
    expect(await asked("locations.json")).toEqual({
      status: answer.status,
      text: answer.body,
    });
    site.isDown = true;
    expect(await asked(file)).toEqual(read);
    site.isDown = false;
    site.beforeCatalog = undefined;
    site.catalog = null;
    expect(await asked(file), "it is gone").toMatchObject({ status: 404 });
  });

test("the debug info has a line for each of the last starts", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  await visited(site, page);
  const starts = () =>
    page.evaluate(async () => {
      const answer = await caches.match("/starts.json");
      return ((await answer?.json()) ?? []) as unknown[];
    });
  await expect.poll(async () => (await starts()).length).toBe(1);
  await page.reload();
  await expect.poll(async () => (await starts()).length).toBe(2);

  await app.openSettings("Über");
  await app.button("Debug-Infos").click();
  // The tests' clock stands still, for the browser's own times, too.
  await expect(page.getByRole("textbox", { name: "Debug-Infos" })).toHaveValue(
    /## Last starts.*\n( {2}\S+Z: .*page received \d+.*\n){2}\n/,
  );
});
