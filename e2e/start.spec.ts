import type { Page } from "@playwright/test";

import { expect, test, WITHOUT_MOTION, type App } from "./app";
import { BEI3, profile, type Stored } from "./data";
import { NO_ANSWER, Site } from "./start";

// The first picture has to come from the page and the few files that it names, all else after it.

test.use(WITHOUT_MOTION);

const PLAN: Stored = {
  profiles: [profile("Plan A", [BEI3])],
  notes: "Blatt 3",
};

/** The parts of the app that come later: every file of it that the page itself does not name */
async function lateParts(site: Site) {
  const html = await (await fetch(site.url)).text();
  return (path: string) => path.startsWith("/assets/") && !html.includes(path);
}

const start = async (site: Site, page: Page) => {
  site.requests.length = 0;
  await site.remember(page.context(), PLAN);
  // Files that are held back keep WebKit from calling it loaded.
  await page.goto(site.url, { waitUntil: "commit" });
};

const showsDay = async (app: App) => {
  await expect(app.block("PHY SU")).toBeVisible();
  await expect(
    app.grid.getByText("08", { exact: false }).first(),
  ).toBeVisible();
  await expect(app.button("Zu heute springen")).toBeVisible();
};

const fontsAreThere = (page: Page) =>
  page.evaluate(async () => void (await document.fonts.ready));

test("the first picture has the day's classes while all that the page does not name is on its way, fonts and catalog too", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  const isLate = await lateParts(site);
  site.hold((path) => isLate(path) || path.startsWith("/catalog/"));
  await start(site, page);
  await showsDay(app);
  await expect(app.button("Einstellungen")).toBeVisible();
  site.release();
});

test("nothing of the first picture moves when the rest arrives", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  const isLate = await lateParts(site);
  site.hold(
    (path) =>
      (isLate(path) && !path.endsWith(".woff2")) ||
      path.startsWith("/catalog/"),
  );
  await start(site, page);
  await showsDay(app);
  await fontsAreThere(page);
  const places = async () => {
    const parts = {
      class: app.block("PHY SU"),
      grid: app.grid,
      week: app.button("Zu heute springen"),
      groups: app.button("Gruppen"),
      settings: app.button("Einstellungen"),
    };
    return Object.fromEntries(
      await Promise.all(
        Object.entries(parts).map(async ([name, part]) => [
          name,
          await part.boundingBox(),
        ]),
      ),
    );
  };
  const before = await places();
  site.release();
  await expect(
    app.button("Plan A: Profil wechseln und exportieren"),
  ).toBeEnabled();
  if (!app.phone) await expect(app.page.getByText("Blatt 3")).toBeVisible();
  await fontsAreThere(page);
  expect(await places()).toEqual(before);
});

test("a press that comes before the rest is not lost", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  site.hold(await lateParts(site));
  await start(site, page);
  await showsDay(app);
  await app.press(app.button("Gruppen"));
  site.release();
  await expect(page.getByRole("heading", { name: "BEI3" })).toBeVisible();
});

test("pressed twice before the rest is there, the welcome adds one timetable", async ({
  app,
  page,
  baseURL,
}) => {
  await using site = await Site.start(baseURL!);
  site.hold(await lateParts(site));
  await page.goto(site.url, { waitUntil: "commit" });
  const empty = app.button("Leeren Stundenplan anlegen");
  await app.press(empty);
  await app.press(empty);
  site.release();
  await expect(empty).toHaveCount(0);
  await expect(page.getByRole("heading", { name: /^Neuer/ })).toHaveText([
    "Neuer Stundenplan",
  ]);
});

test("nor is the key of the notes", async ({ app, page, baseURL }) => {
  test.skip(app.phone, "it has no keys");
  await using site = await Site.start(baseURL!);
  site.hold(await lateParts(site));
  await start(site, page);
  await showsDay(app);
  await page.keyboard.press("n");
  site.release();
  await expect(app.notes).toBeFocused();
  await expect(app.notes).toHaveValue("Blatt 3");
});

test.describe("a part that cannot be loaded", () => {
  // Firefox names an error that is logged so.
  test.use({ expectedErrors: new RegExp(`${NO_ANSWER.source}|JSHandle`, "i") });

  test("leaves the week standing, and comes as soon as it can", async ({
    app,
    page,
    baseURL,
  }) => {
    await using site = await Site.start(baseURL!);
    const isLate = await lateParts(site);
    site.isMissing = isLate;
    await start(site, page);
    await showsDay(app);
    const mostAsked = () => {
      const times = new Map<string, number>();
      for (const path of site.requests.filter(isLate))
        times.set(path, (times.get(path) ?? 0) + 1);
      return Math.max(...times.values());
    };
    // Some browsers ask twice at once, for the preload and for the import.
    await expect
      .poll(mostAsked, { message: "it is asked for again", timeout: 15_000 })
      .toBeGreaterThan(2);
    await showsDay(app);
    await app.press(app.button("Gruppen"));
    site.isMissing = () => false;
    await expect(page.getByRole("heading", { name: "BEI3" })).toBeVisible({
      // Asked for every other second, one part after the other
      timeout: 15_000,
    });
  });

  test("on a press says so in its place, and comes with the next press once there is a network", async ({
    app,
    page,
    baseURL,
  }) => {
    await using site = await Site.start(baseURL!);
    await start(site, page);
    await showsDay(app);
    await expect(
      app.button("Plan A: Profil wechseln und exportieren"),
    ).toBeEnabled();
    // Till the part that says it is there, too
    await expect(page.getByRole("alert")).toBeAttached();
    await page.waitForLoadState("networkidle");
    site.isDown = true;
    await app.press(app.button(/KW 43/));
    await expect(
      app.toasts.getByText(
        "Ein Teil der App konnte nicht geladen werden. Vielleicht bist du offline, oder es gibt eine neue Version. Deine Daten sind auf diesem Gerät sicher.",
      ),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    // Nor does the browser's error page take the place of the app.
    await showsDay(app);
    site.isDown = false;
    await app.press(app.button(/KW 43/));
    await expect(page.getByRole("grid")).toBeVisible();
  });

  const NOT_LOADED = /^Ein Teil der App konnte nicht geladen werden/;
  const settings = (page: Page) =>
    page.getByRole("navigation", { name: "Einstellungen" });
  for (const { what, file, way, name, shown } of [
    {
      what: "the settings",
      file: "/assets/area-parts-",
      way: undefined,
      name: "Einstellungen",
      shown: settings,
    },
    {
      what: "a menu",
      file: "/assets/popup-popover-parts-",
      way: undefined,
      name: "Plan A: Profil wechseln und exportieren",
      shown: (page: Page) => page.getByRole("button", { name: "Neues Profil" }),
    },
    {
      what: "a dialog above the settings",
      file: "/assets/popup-dialog-parts-",
      way: "Sicherung",
      name: "Daten löschen…",
      shown: (page: Page) => page.getByRole("checkbox", { name: "Notizen" }),
    },
  ])
    test(`does not open long after the press: ${what}`, async ({
      app,
      page,
      baseURL,
    }) => {
      await using site = await Site.start(baseURL!);
      const isIt = (path: string) => path.startsWith(file);
      site.isMissing = isIt;
      await start(site, page);
      await showsDay(app);
      if (way) await app.openSettings(way);
      const askedAgain = async () => {
        const before = site.requests.filter(isIt).length;
        await expect
          .poll(() => site.requests.filter(isIt).length, { timeout: 10_000 })
          .toBeGreaterThan(before);
      };
      await app.press(app.button(name));
      // The message may be that of a miss before the press.
      await askedAgain();
      await expect(app.toasts.getByText(NOT_LOADED)).toHaveCount(1);
      site.isMissing = () => false;
      await askedAgain();
      await page.waitForLoadState("networkidle");
      await expect(shown(page)).toHaveCount(0);
      await app.press(app.button(name));
      await expect(shown(page)).toBeVisible();
    });

  test("does not open long after the press where nothing but the first picture has come", async ({
    app,
    page,
    baseURL,
  }) => {
    await using site = await Site.start(baseURL!);
    site.isMissing = await lateParts(site);
    await start(site, page);
    await showsDay(app);
    await app.press(app.button("Einstellungen"));
    await expect(app.button("Einstellungen")).toHaveAttribute(
      "aria-pressed",
      "false",
      {
        timeout: 10_000,
      },
    );
    site.isMissing = () => false;
    await expect(
      app.button("Plan A: Profil wechseln und exportieren"),
    ).toBeEnabled({
      timeout: 15_000,
    });
    await page.waitForLoadState("networkidle");
    await expect(settings(page)).toHaveCount(0);
  });

  test("does not open or focus a panel long after the press", async ({
    app,
    page,
    baseURL,
  }) => {
    await using site = await Site.start(baseURL!);
    site.isMissing = await lateParts(site);
    await start(site, page);
    await showsDay(app);
    // On a wide screen the notes have their room from the start, and the key leads into them.
    if (app.phone) await app.press(app.button("Gruppen"));
    else await page.keyboard.press("n");
    const isLater = (path: string) => path.startsWith("/assets/Later-");
    const misses = () => site.requests.filter(isLater).length;
    const before = misses();
    await expect.poll(misses, { timeout: 15_000 }).toBeGreaterThan(before + 1);
    site.isMissing = () => false;
    await expect(
      app.button("Plan A: Profil wechseln und exportieren"),
    ).toBeEnabled({ timeout: 15_000 });
    await expect(app.toasts.getByText(NOT_LOADED)).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(app.button("Gruppen")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await expect(app.button("Notizen")).toHaveAttribute(
      "aria-pressed",
      app.phone ? "false" : "true",
    );
    if (!app.phone) await expect(app.notes).not.toBeFocused();
  });

  test("that nobody asked for is no failed press: the app only offers, once, to load the page anew", async ({
    app,
    page,
    baseURL,
  }) => {
    test.skip(app.phone, "it has no tooltips");
    await using site = await Site.start(baseURL!);
    const isTip = (path: string) => path.startsWith("/assets/icon-button-tip-");
    site.isMissing = isTip;
    await start(site, page);
    await showsDay(app);
    await expect(app.notes).toBeVisible();
    const tries = () => site.requests.filter(isTip).length;
    for (let press = 0; press < 2; press++) {
      const before = tries();
      await app.grid.click({ position: { x: 2, y: 2 } });
      await expect.poll(tries, { timeout: 10_000 }).toBeGreaterThan(before + 1);
    }
    await expect(app.toasts.getByRole("listitem")).toHaveText([
      /^Ein Teil der App fehlt/,
    ]);
    await expect(app.toasts.getByText(NOT_LOADED)).toHaveCount(0);
  });
});

test.describe("a dark device", () => {
  test.use({ colorScheme: "dark" });

  test("sees no white before the app runs", async ({ page, baseURL }) => {
    await using site = await Site.start(baseURL!);
    site.hold((path) => /^\/assets\/.*\.js$/.test(path));
    await site.remember(page.context(), PLAN);
    await page.goto(site.url, { waitUntil: "commit" });
    // Of the page or, where it has none, of the empty canvas
    await expect
      .poll(() =>
        page.evaluate(() => {
          if (!document.body) return 255;
          const pen = document.createElement("canvas").getContext("2d")!;
          pen.fillStyle = matchMedia("(prefers-color-scheme: dark)").matches
            ? "black"
            : "white";
          pen.fillRect(0, 0, 1, 1);
          for (const part of [document.documentElement, document.body]) {
            pen.fillStyle = getComputedStyle(part).backgroundColor;
            pen.fillRect(0, 0, 1, 1);
          }
          return Math.max(...pen.getImageData(0, 0, 1, 1).data.slice(0, 3));
        }),
      )
      .toBeLessThan(32);
    site.release();
  });
});

test("a part that the server holds back does not open long after the press either, and it is said", async ({
  app,
  page,
  baseURL,
}) => {
  test.setTimeout(60_000);
  await using site = await Site.start(baseURL!);
  await start(site, page);
  await showsDay(app);
  await expect(
    app.button("Plan A: Profil wechseln und exportieren"),
  ).toBeEnabled();
  // Till the part that says it is there, too
  await expect(page.getByRole("alert")).toBeAttached();
  await page.waitForLoadState("networkidle");
  site.hold(() => true);
  await app.press(app.button(/KW 43/));
  // Twice as long as the app waits for a file of the catalog
  await expect(
    app.toasts.getByText(/^Ein Teil der App konnte nicht geladen werden/),
  ).toBeVisible({ timeout: 30_000 });
  site.release();
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("grid")).toHaveCount(0);
});

test.describe("without the code of the welcome", () => {
  test.use({ expectedErrors: NO_ANSWER });

  test("its third button leaves no error unhandled", async ({
    app,
    page,
    baseURL,
  }) => {
    const unhandled: string[] = [];
    page.on("pageerror", ({ message }) => unhandled.push(message));
    await using site = await Site.start(baseURL!);
    site.isMissing = await lateParts(site);
    await page.goto(site.url, { waitUntil: "commit" });
    const empty = app.button("Leeren Stundenplan anlegen");
    await app.press(empty);
    await expect
      .poll(() =>
        site.requests.some((path) => path.includes("empty-timetable")),
      )
      .toBe(true);
    // Asked for once more, so the answer to the first time has come
    const isLater = (path: string) => path.startsWith("/assets/Later-");
    const asked = () => site.requests.filter(isLater).length;
    const before = asked();
    await expect.poll(asked, { timeout: 15_000 }).toBeGreaterThan(before);
    expect(unhandled).toEqual([]);
  });
});
