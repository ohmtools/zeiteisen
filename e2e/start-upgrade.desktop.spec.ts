import { existsSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";

import { expect, test, WITHOUT_MOTION, type App } from "./app";
import {
  BEI3,
  DEGREE,
  LOCATIONS,
  profile,
  SUBJECTS,
  timetable,
  type Stored,
} from "./data";
import { isKept, lookForUpdate, NO_ANSWER, Site, storage } from "./start";

// Two builds, one after the other at one address, as a device lives through a release:
// OLD_BUILD=<folder> NEW_BUILD=<folder> bunx playwright test start-upgrade
const { OLD_BUILD = "", NEW_BUILD = "" } = process.env;

test.skip(!OLD_BUILD || !NEW_BUILD, "needs the folders of two builds");
test.use({
  ...WITHOUT_MOTION,
  serviceWorkers: "allow",
  // The language comes from the storage
  locale: "en-GB",
  expectedErrors: NO_ANSWER,
});

const UPDATE = "Eine neue Version ist verfügbar.";

/** Every key that a released version may have left on a device */
const EVERYTHING: Stored = {
  profiles: [
    profile("Plan A", [
      BEI3,
      timetable("Wahlfach", SUBJECTS.slice(0, 1), {
        off: [0],
        origin: { kind: "catalog", path: "EI/BEI3.timetable" },
        rejected: ["abcdefgh"],
      }),
    ]),
    profile("Größe „B“", [timetable("Leer", [])], true),
  ],
  active: "Plan A",
  notes: "- [ ] Blatt 3 für @[MA3 Ue 2.1]\n",
  raw: {
    PARAGLIDE_LOCALE: "de",
    "tt.locations.v1": JSON.stringify(LOCATIONS),
    "tt.degrees.v1": JSON.stringify([{ name: "B-EI", data: DEGREE }]),
    "tt.sources.v1": JSON.stringify({ dates: null, datesManual: true }),
    "tt.catalogmode.v1": JSON.stringify("freeze"),
    "tt.catalogurl.v1": JSON.stringify(null),
    "tt.width.notes.v1": "420",
    "tt.width.groups.v1": "500",
    "tt.ioshint.v1": "shown",
  },
};

/** The catalog's own copy may come and go; all else is the person's. */
const ownData = async (page: Page) => {
  const { "tt.catalog.v1": _, ...own } = await storage(page);
  return own;
};

const isIn = (build: string) => (file: string) =>
  existsSync(path.join(build, file));

/** What the page is made of */
const loadedFiles = (page: Page) =>
  page
    .locator("script[src], link[rel=stylesheet], link[rel=modulepreload]")
    .evaluateAll((parts) =>
      parts
        .map((part) => part.getAttribute("src") ?? part.getAttribute("href")!)
        .map((address) => new URL(address, document.baseURI).pathname)
        .filter((file) => file.startsWith("/assets/")),
    )
    // The page is loading anew.
    .catch(() => []);

const runs = (page: Page, build: string) =>
  expect
    .poll(async () => {
      const files = await loadedFiles(page);
      return files.length > 0 && files.every(isIn(build));
    })
    .toBe(true);

const keptFiles = (page: Page) =>
  page.evaluate(async () => {
    const files: string[] = [];
    for (const name of await caches.keys())
      for (const { url } of await (await caches.open(name)).keys())
        files.push(new URL(url).pathname);
    return files.filter((file) => file.startsWith("/assets/"));
  });

/** The device has used the old build and holds it. */
async function used(site: Site, page: Page) {
  await site.remember(page.context(), EVERYTHING);
  await page.goto(site.url);
  await isKept(page);
  await page.reload();
  await runs(page, OLD_BUILD);
}

const showsPlan = async (app: App) => {
  await expect(app.block("MA3 SU")).toBeVisible();
  await expect(app.button(/Profil wechseln und exportieren$/)).toBeVisible();
};

/** Takes what is offered */
async function update(app: App) {
  await expect(app.toasts.getByText(UPDATE, { exact: true })).toBeVisible();
  await app.press(app.button("Neu laden", app.toasts));
}

test("a device goes on with the new version and all its data, offline too, and back again", async ({
  app,
  page,
}) => {
  await using site = await Site.start(OLD_BUILD);
  await used(site, page);
  await showsPlan(app);
  const data = await ownData(page);
  for (const [key, value] of Object.entries(EVERYTHING.raw!))
    expect(data).toHaveProperty([key], value);

  for (const [from, to] of [
    [OLD_BUILD, NEW_BUILD],
    [NEW_BUILD, OLD_BUILD],
  ]) {
    await test.step(`${from} → ${to}`, async () => {
      site.from = to;
      await lookForUpdate(page);
      await runs(page, from);
      await update(app);
      await runs(page, to);
      await showsPlan(app);
      expect(await ownData(page)).toEqual(data);
      await expect(app.toasts.getByText(UPDATE)).toHaveCount(0);
      await expect
        .poll(
          async () => (await keptFiles(page)).filter((file) => !isIn(to)(file)),
          {
            message: "files of the version before",
          },
        )
        .toEqual([]);

      site.isDown = true;
      await page.reload();
      await runs(page, to);
      await showsPlan(app);
      await app.openPanel("Gruppen");
      await page.goto(`${site.url}s/`);
      await showsPlan(app);
      await expect(page).toHaveURL(site.url);
      expect(await ownData(page)).toEqual(data);
      site.isDown = false;
    });
  }
});

test("a second open tab goes along", async ({ app, page, context }) => {
  await using site = await Site.start(OLD_BUILD);
  await used(site, page);
  const other = await context.newPage();
  await other.goto(site.url);
  await runs(other, OLD_BUILD);
  site.from = NEW_BUILD;
  await lookForUpdate(page);
  await update(app);
  await runs(page, NEW_BUILD);
  await runs(other, NEW_BUILD);
  await showsPlan(app.inTab(other));
});

test("who never presses the button has the new version once the app was closed", async ({
  app,
  page,
  context,
}) => {
  await using site = await Site.start(OLD_BUILD);
  await used(site, page);
  const data = await ownData(page);
  site.from = NEW_BUILD;
  await lookForUpdate(page);
  await expect(app.toasts.getByText(UPDATE, { exact: true })).toBeVisible();
  await page.close();
  await expect(async () => {
    const next = await context.newPage();
    try {
      await next.goto(site.url);
      await showsPlan(app.inTab(next));
      expect((await loadedFiles(next)).every(isIn(NEW_BUILD))).toBe(true);
      expect(await ownData(next)).toEqual(data);
    } finally {
      await next.close();
    }
  }).toPass();
});
