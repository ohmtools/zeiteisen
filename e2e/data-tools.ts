import type { BrowserContext, Page } from "@playwright/test";

import { type App, expect, type TextFile } from "./app";
import {
  BEI3,
  DATES,
  DEGREE,
  LOCATIONS,
  profile,
  hashOf,
  served,
  type CatalogFiles,
  type Stored,
  type Subject,
} from "./data";

export const PLAN_A = profile("Plan A", [BEI3]);

export const OWN_DATES = {
  year: 2026,
  lectureStart: "2026-10-12",
  lectureEnd: "2027-01-29",
  events: [
    {
      title: { de: "Eigener Tag", en: "Own day" },
      startDate: "2026-10-21",
      noLectures: false,
    },
  ],
};

/** What the browser itself says about a request without an answer */
export const MISSING =
  /interactive-widget|Failed to load resource|CORS|access control/;

export const file = (name: string, content: unknown): TextFile => ({
  name,
  text: typeof content === "string" ? content : JSON.stringify(content),
});

/** What is stored under a key, read as JSON; `null`: nothing */
export async function storedJson(app: App, key: string): Promise<unknown> {
  const text = await app.stored(key);
  return text === null ? null : JSON.parse(text);
}

/** Every key of the app with its text */
export const storedTexts = (page: Page): Promise<Record<string, string>> =>
  page.evaluate(() => ({ ...localStorage }));

/** From now on, until the page is loaded again, the browser refuses to write or remove these keys. */
export const refuse = (
  page: Page,
  { write = [], remove = [] }: { write?: string[]; remove?: string[] },
) =>
  page.evaluate(
    ({ write, remove }) => {
      const storage = Storage.prototype;
      const { setItem, removeItem } = storage;
      storage.setItem = function (key, value) {
        if (write.includes(key) || write.includes("*"))
          throw new DOMException("refused", "QuotaExceededError");
        setItem.call(this, key, value);
      };
      storage.removeItem = function (key) {
        if (remove.includes(key)) throw new DOMException("refused");
        removeItem.call(this, key);
      };
    },
    { write, remove },
  );

/** From now on, until the page is loaded again, the storage is full with this many characters more. */
export const leaveRoom = (page: Page, characters: number) =>
  page.evaluate((characters) => {
    const used = (except?: string) =>
      Object.entries(localStorage)
        .filter(([key]) => key !== except)
        .reduce((sum, [key, value]) => sum + key.length + value.length, 0);
    const limit = used() + characters;
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function (key, value) {
      if (used(key) + key.length + value.length > limit)
        throw new DOMException("full", "QuotaExceededError");
      setItem.call(this, key, value);
    };
  }, characters);

/** What lies in the catalog from now on; `null`: it does not answer. */
export const serve = (
  context: BrowserContext,
  files: CatalogFiles | null,
  at = "**/catalog/**",
) =>
  context.route(at, (route) => {
    const { pathname } = new URL(route.request().url());
    const path = decodeURIComponent(pathname).replace(/^.*?\/catalog\//, "");
    const json = files && served(files)[path];
    return json
      ? route.fulfill({ json, headers: { "Access-Control-Allow-Origin": "*" } })
      : route.fulfill({ status: 404 });
  });

/** The moment the app has kept what the catalog holds */
export const catalogRead = (app: App, path = "locations.json") =>
  expect
    .poll(async () => {
      const kept = (await storedJson(app, "tt.catalog.v1")) as {
        files?: object;
      } | null;
      return Object.keys(kept?.files ?? {});
    })
    .toContain(path);

export const DEGREE_FILES = [{ name: "B-EI", data: DEGREE }];

/** Something under every key the app has */
export const FULL: Stored = {
  profiles: [PLAN_A, profile("Plan B")],
  active: "Plan A",
  notes: "Übungsblatt 3",
  raw: {
    "tt.locations.v1": JSON.stringify(LOCATIONS),
    "tt.degrees.v1": JSON.stringify(DEGREE_FILES),
    "tt.sources.v1": JSON.stringify({ dates: null, datesManual: true }),
    "tt.catalogmode.v1": JSON.stringify("freeze"),
  },
};

/** What a backup of `FULL` holds, and nothing else */
export const FULL_BACKUP = {
  v: 1,
  profiles: [PLAN_A, profile("Plan B")],
  active: "Plan A",
  dates: DATES,
  locations: LOCATIONS,
  degrees: DEGREE_FILES,
  sources: { dates: null, datesManual: true },
  catalogMode: "freeze",
  catalogUrl: null,
  notes: "Übungsblatt 3",
};

/** Another section of the open settings, on the wide screen */
export const section = (app: App, name: string) =>
  app.button(name, app.page.getByRole("navigation")).click();

/** A popup by its title: on the phone a question is a drawer, which is a plain dialog. */
export const popup = ({ page }: App, name: string) =>
  page
    .getByRole("dialog", { name, exact: true })
    .or(page.getByRole("alertdialog", { name, exact: true }));

/** A share link that names timetables with all of their classes */
export const linkTo = (...timetables: Subject[][]) =>
  `https://zeiteisen.example.org/s/#v=1&${timetables
    .map((subjects) => `t=${hashOf(subjects)}`)
    .join("&")}`;

export const openProfileMenu = async (app: App, active: string) => {
  await app.press(app.button(`${active}: Profil wechseln und exportieren`));
  await expect(popup(app, "Profile")).toBeVisible();
};

export const importDialog = (app: App) => popup(app, "Profil importieren");

export const openImport = async (app: App, active: string) => {
  await openProfileMenu(app, active);
  await app.press(app.button("Importieren…"));
  await expect(importDialog(app)).toBeVisible();
};
