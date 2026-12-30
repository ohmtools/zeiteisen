import type { BrowserContext, Page } from "@playwright/test";

import { expect, test, type App } from "./app";
import {
  CATALOG,
  DATES,
  DEGREE,
  LOCATIONS,
  profile,
  served,
  SUBJECTS,
  timetable,
  type Stored,
} from "./data";
import {
  catalogRead,
  file,
  MISSING,
  OWN_DATES,
  PLAN_A,
  popup,
  refuse,
  section,
  serve,
  storedJson,
} from "./data-tools";

type Cache = {
  index: { files: { path: string }[] } | null;
  files: Record<string, { hash: string; data: unknown }>;
};

const NEWER = {
  ...CATALOG,
  "dates.json": { ...DATES, lectureEnd: "2027-01-29" },
  "locations.json": {
    locations: [{ ...LOCATIONS.locations[0], name: "Keßlerplatz (neu)" }],
  },
  "degrees/B-EI.degree": {
    subjects: [{ ...DEGREE.subjects[0], lp: 8 }],
  },
};
const OWN_URL = "https://catalog.example.org/catalog/";
const NEWS = {
  dates: "Globale Termine aus dem Katalog aktualisiert.",
  locations: "Standorte aus dem Katalog aktualisiert.",
  degrees: "Studiengänge aus dem Katalog aktualisiert.",
};
const REFUSED = /^Dein Browser hat das Speichern abgelehnt/;

const cacheOf = async (app: App) =>
  (await storedJson(app, "tt.catalog.v1")) as Cache;
const lpOf = async (app: App) => {
  const degree = (await cacheOf(app)).files["degrees/B-EI.degree"];
  return (degree?.data as typeof DEGREE | undefined)?.subjects[0].lp;
};
const mode = (app: App, name: string) => app.tab(name).click();
const toast = (app: App, text: string | RegExp) =>
  expect(app.toasts.getByText(text)).toBeVisible();

/** Waits until the first visit has brought everything. */
const visited = async (app: App, stored: Stored = {}) => {
  await app.open({ profiles: [PLAN_A], dates: null, ...stored });
  await catalogRead(app);
  await expect
    .poll(() => storedJson(app, "tt.sources.v1"))
    .toMatchObject({ dates: { path: "dates.json" } });
};

/** Another app window hid this one, and it comes back. */
const comeBack = (page: Page) =>
  page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

const asked = (context: BrowserContext) => {
  const paths: string[] = [];
  context.on("request", (request) => {
    if (request.url().includes("/catalog/")) paths.push(request.url());
  });
  return paths;
};

test.use({ catalog: CATALOG });

test.describe("reading it", () => {
  test("a first visit brings dates, locations and degree programs without a word", async ({
    app,
  }) => {
    await visited(app);
    expect(await storedJson(app, "tt.dates.v1")).toEqual(DATES);
    expect(Object.keys((await cacheOf(app)).files).sort()).toEqual([
      "dates.json",
      "degrees/B-EI.degree",
      "locations.json",
    ]);
    await expect(app.toasts.getByText(/Katalog aktualisiert/)).toHaveCount(0);
  });

  test("what is newer is called what the settings call it", async ({
    app,
    context,
    page,
  }) => {
    await visited(app);
    await serve(context, NEWER);
    await page.reload();
    await toast(app, /^Standorte .*aktualisiert\.$/);
    await toast(app, /^Studiengänge .*aktualisiert\.$/);
  });

  test("what is newer comes and says so, a file that did not change is not asked for again", async ({
    app,
    context,
    page,
  }) => {
    await visited(app);
    const paths = asked(context);
    await page.reload();
    await expect(app.block("PHY SU")).toBeVisible();
    await expect.poll(() => paths.length).toBeGreaterThan(0);
    await serve(context, NEWER);
    await page.reload();
    for (const news of Object.values(NEWS)) await toast(app, news);
    expect(await storedJson(app, "tt.dates.v1")).toEqual(NEWER["dates.json"]);
    expect(await lpOf(app)).toBe(8);
    expect(
      paths.filter((path) => path.endsWith("locations.json")),
    ).toHaveLength(1);
  });

  test("timetables never change by themselves", async ({
    app,
    context,
    page,
  }) => {
    const origin = { kind: "catalog", path: "EI/BEI3.timetable" } as const;
    const mine = profile("Plan A", [timetable("BEI3", SUBJECTS, { origin })]);
    await visited(app, { profiles: [mine] });
    await serve(context, {
      ...NEWER,
      "timetables/EI/BEI3.timetable": SUBJECTS.slice(1),
    });
    await page.reload();
    await toast(app, NEWS.locations);
    expect(await storedJson(app, "tt.profiles.v1")).toEqual([mine]);
  });

  test("nothing is said about files that the user's own replace", async ({
    app,
    context,
    page,
  }) => {
    await visited(app, {
      raw: {
        "tt.locations.v1": JSON.stringify(LOCATIONS),
        "tt.degrees.v1": JSON.stringify([{ name: "b-ei", data: DEGREE }]),
      },
    });
    await serve(context, NEWER);
    await page.reload();
    await toast(app, NEWS.dates);
    await expect.poll(() => lpOf(app)).toBe(8);
    await expect(app.toasts.getByText(NEWS.locations)).toHaveCount(0);
    await expect(app.toasts.getByText(NEWS.degrees)).toHaveCount(0);
  });

  test("dates that are not what the index announced, or cannot be read, are not taken", async ({
    app,
    context,
    page,
  }) => {
    await visited(app);
    const index = served(NEWER)["index.json"];
    const wrong = { ...served(NEWER), "dates.json": OWN_DATES };
    await context.route("**/catalog/**", (route) => {
      const path = decodeURIComponent(route.request().url()).replace(
        /^.*?\/catalog\//,
        "",
      );
      return route.fulfill({
        json: path === "index.json" ? index : wrong[path as "dates.json"],
      });
    });
    await page.reload();
    await toast(app, NEWS.locations);
    expect(await storedJson(app, "tt.dates.v1")).toEqual(DATES);
    await serve(context, { ...NEWER, "dates.json": { year: "x" } });
    const came = page.waitForResponse("**/catalog/dates.json");
    await page.reload();
    await (await came).finished();
    await expect(app.block("PHY SU")).toBeVisible();
    expect(await storedJson(app, "tt.dates.v1")).toEqual(DATES);
  });

  test.describe("with something missing", () => {
    test.use({ expectedErrors: MISSING });

    test("a broken or missing file leaves the one the device has", async ({
      app,
      context,
      page,
    }) => {
      await visited(app);
      const files = served(NEWER);
      await context.route("**/catalog/**", (route) => {
        const path = decodeURIComponent(route.request().url()).replace(
          /^.*?\/catalog\//,
          "",
        );
        if (path === "locations.json")
          return route.fulfill({ json: { locations: "?" } });
        if (path.endsWith(".degree")) return route.fulfill({ status: 404 });
        return route.fulfill({ json: files[path] });
      });
      await page.reload();
      await toast(app, NEWS.dates);
      expect((await cacheOf(app)).files["locations.json"].data).toEqual(
        LOCATIONS,
      );
      expect(await lpOf(app)).toBe(6);
      await expect(app.toasts.getByText(NEWS.locations)).toHaveCount(0);
      await expect(app.toasts.getByText(NEWS.degrees)).toHaveCount(0);
    });

    test("a catalog that does not answer changes nothing and is not mentioned", async ({
      app,
      context,
      page,
    }) => {
      await visited(app);
      const before = await cacheOf(app);
      await context.route("**/catalog/**", (route) => route.abort());
      const failed = page.waitForEvent("requestfailed");
      await page.reload();
      await failed;
      await expect(app.block("PHY SU")).toBeVisible();
      expect(await cacheOf(app)).toEqual(before);
      expect(await storedJson(app, "tt.dates.v1")).toEqual(DATES);
      await expect(app.toasts.getByText(/Katalog/)).toHaveCount(0);
    });
  });

  test("it is read again when the app comes back after a minute, not before", async ({
    app,
    context,
    page,
  }) => {
    await visited(app);
    await serve(context, NEWER);
    const paths = asked(context);
    await context.clock.setFixedTime("2026-10-21T10:00:50+02:00");
    await comeBack(page);
    await context.clock.setFixedTime("2026-10-21T10:01:10+02:00");
    await comeBack(page);
    await toast(app, NEWS.locations);
    expect(paths.filter((path) => path.endsWith("index.json"))).toHaveLength(1);
  });

  test("it is read again at once when the connection comes back, and for the timetable picker", async ({
    app,
    context,
    page,
  }) => {
    await visited(app);
    await serve(context, NEWER);
    await page.evaluate(() => dispatchEvent(new Event("online")));
    await toast(app, NEWS.locations);
    const paths = asked(context);
    await app.openPanel("Gruppen");
    await app.button("Stundenpläne hinzufügen").first().click();
    await expect
      .poll(() => paths.filter((path) => path.endsWith("index.json")).length)
      .toBe(1);
  });
});

test.describe("its mode", () => {
  const open = async (app: App) => {
    await visited(app);
    await app.openSettings("Katalog");
  };

  test("is one of three, each with what it means", async ({ app }) => {
    await open(app);
    const modes = app.page.getByRole("tablist", { name: "Modus" });
    await expect(modes.getByRole("tab")).toHaveText([
      "Ignorieren",
      "Auto-Update",
      "Einfrieren",
    ]);
    await expect(app.tab("Auto-Update")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    for (const [name, stored, text] of [
      ["Einfrieren", "freeze", /bleiben auf diesem Gerät unverändert/],
      ["Auto-Update", "auto", /werden aktuell gehalten/],
      ["Ignorieren", "ignore", /^Der Katalog wird gar nicht gelesen/],
    ] as const) {
      await mode(app, name);
      await expect(app.page.getByText(text)).toBeVisible();
      expect(await storedJson(app, "tt.catalogmode.v1")).toBe(stored);
    }
  });

  test("“Ignorieren” takes away at once all that came from it, and asks nothing more", async ({
    app,
    context,
    page,
  }) => {
    await open(app);
    await mode(app, "Ignorieren");
    await toast(app, "Globale Termine aus dem Katalog entfernt.");
    expect(await cacheOf(app)).toEqual({ index: null, files: {} });
    expect(await storedJson(app, "tt.dates.v1")).toBeNull();
    expect(await storedJson(app, "tt.sources.v1")).toEqual({
      dates: null,
      datesManual: false,
    });
    const paths = asked(context);
    await page.reload();
    await expect(page.getByRole("main")).toBeVisible();
    await page.evaluate(() => dispatchEvent(new Event("online")));
    expect(paths).toEqual([]);

    await app.openSettings("Katalog");
    await mode(app, "Auto-Update");
    await catalogRead(app);
    await expect.poll(() => storedJson(app, "tt.dates.v1")).toEqual(DATES);
  });

  test("“Ignorieren” leaves the user's own dates, locations and degree programs", async ({
    app,
  }) => {
    const own = {
      "tt.sources.v1": '{"dates":null,"datesManual":true}',
      "tt.locations.v1": JSON.stringify(LOCATIONS),
      "tt.degrees.v1": JSON.stringify([{ name: "B-X", data: DEGREE }]),
    };
    await app.open({ profiles: [PLAN_A], dates: OWN_DATES, raw: own });
    await catalogRead(app);
    await app.openSettings("Katalog");
    await mode(app, "Ignorieren");
    await expect.poll(() => cacheOf(app)).toEqual({ index: null, files: {} });
    expect(await storedJson(app, "tt.dates.v1")).toEqual(OWN_DATES);
    for (const [key, text] of Object.entries(own))
      expect(await storedJson(app, key)).toEqual(JSON.parse(text));
    await expect(
      app.toasts.getByText("Globale Termine aus dem Katalog entfernt."),
    ).toHaveCount(0);
  });

  test("“Einfrieren” keeps every file as it is, also one the catalog no longer has, but knows its timetables", async ({
    app,
    context,
    page,
  }) => {
    await open(app);
    await mode(app, "Einfrieren");
    const { "locations.json": _, ...without } = NEWER;
    const added = "timetables/EI/BEI7.timetable";
    await serve(context, { ...without, [added]: SUBJECTS });
    const files = (await cacheOf(app)).files;
    await page.reload();
    await expect
      .poll(async () =>
        (await cacheOf(app)).index?.files.map(({ path }) => path),
      )
      .toContain(added);
    expect((await cacheOf(app)).files).toEqual(files);
    expect(await storedJson(app, "tt.dates.v1")).toEqual(DATES);
    await expect(app.toasts.getByText(/Katalog aktualisiert/)).toHaveCount(0);
    await app.openSettings("Katalog");
    await mode(app, "Auto-Update");
    await toast(app, NEWS.dates);
    await expect.poll(() => lpOf(app)).toBe(8);
  });

  test("“Ignorieren” promises no timetables once the device is online again", async ({
    app,
    context,
  }) => {
    await app.open({
      profiles: [PLAN_A],
      raw: { "tt.catalogmode.v1": '"ignore"' },
    });
    await app.openPanel("Gruppen");
    await app.page.waitForLoadState("networkidle");
    await context.setOffline(true);
    await app.button("Stundenpläne hinzufügen").first().click();
    await expect(
      app.dialog.getByText(/^Noch keine Stundenpläne zur Auswahl/),
    ).toBeVisible();
    await expect(app.dialog.getByText("Katalog nicht erreichbar")).toHaveCount(
      0,
    );
    await expect(app.toasts.getByText(/^Du bist offline/)).toHaveCount(0);
  });

  test("a mode the browser refuses to store holds in this tab, which says so", async ({
    app,
    page,
  }) => {
    await open(app);
    await refuse(page, { write: ["tt.catalogmode.v1"] });
    await mode(app, "Einfrieren");
    await toast(app, REFUSED);
    await expect(app.tab("Einfrieren")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await section(app, "Sicherung");
    const backup = await app.download(app.button("Sicherung speichern"));
    expect(JSON.parse(backup.text).catalogMode).toBe("freeze");
  });

  test("“Ignorieren” takes the dates off the grid also where nothing can be stored", async ({
    app,
    page,
  }) => {
    await visited(app);
    await expect(page.getByText(/Rückmeldung/).first()).toBeVisible();
    await app.openSettings("Katalog");
    await refuse(page, { write: ["*"] });
    await mode(app, "Ignorieren");
    await toast(app, REFUSED);
    await expect(page.getByText(/Rückmeldung/)).toHaveCount(0);
  });
});

test.describe("its address", () => {
  const dialog = (app: App) => popup(app, "Katalog-URL");
  const field = (app: App) => dialog(app).getByLabel("URL", { exact: true });
  const save = (app: App) => app.button("Speichern", dialog(app));
  const again = (app: App) => app.button(/^Katalog-URL…/).click();
  const open = async (app: App) => {
    await app.openSettings("Katalog");
    await again(app);
  };

  test("takes a folder's https address only, http on this computer", async ({
    app,
  }) => {
    await app.open({ profiles: [PLAN_A] });
    await open(app);
    await expect(field(app)).toBeFocused();
    await expect(field(app)).toHaveAttribute(
      "placeholder",
      new URL("/catalog/", app.page.url()).href,
    );
    for (const address of [
      "catalog",
      "http://example.org/",
      "ftp://example.org/",
      "https://example.org/?a=1",
      "https://example.org/#a",
      "https://me:secret@example.org/",
      "http://[::1]/",
    ]) {
      await field(app).fill(address);
      await expect(field(app), address).toHaveAttribute("aria-invalid", "true");
      await expect(field(app)).toHaveAccessibleDescription(
        /^Gib eine vollständige Adresse ein, die mit https:\/\/ beginnt/,
      );
      await expect(save(app)).toBeDisabled();
      await field(app).press("Enter");
      await expect(dialog(app)).toBeVisible();
    }
    for (const address of [
      "https://example.org",
      "http://localhost:8080/k/",
      "http://127.0.0.1/",
      "",
    ]) {
      await field(app).fill(address);
      await expect(field(app), address).not.toHaveAttribute(
        "aria-invalid",
        "true",
      );
      await expect(save(app)).toBeEnabled();
    }
    expect(await app.stored("tt.catalogurl.v1")).toBeNull();
  });

  test.fail("keeps a space that is typed in it", async ({ app }) => {
    await app.open({ profiles: [PLAN_A] });
    await open(app);
    await field(app).pressSequentially("https://example.org/Mein Katalog");
    await expect(field(app)).toHaveValue("https://example.org/Mein Katalog");
  });

  test("a new one drops what the old catalog brought and reads the new one, without a word about dates", async ({
    app,
    context,
  }) => {
    await visited(app);
    await serve(context, NEWER, `${OWN_URL}**`);
    await open(app);
    await field(app).fill(`  ${OWN_URL} `);
    await field(app).press("Enter");
    await expect(dialog(app)).toHaveCount(0);
    await toast(app, "Katalog-URL gespeichert.");
    await expect(app.button(/^Katalog-URL…/)).toHaveAccessibleName(
      "Katalog-URL… eigene",
    );
    expect(await storedJson(app, "tt.catalogurl.v1")).toBe(OWN_URL);
    await expect
      .poll(() => storedJson(app, "tt.dates.v1"))
      .toEqual(NEWER["dates.json"]);
    await expect(
      app.toasts.getByText(/^(Globale Termine|Raum|Fächer)/),
    ).toHaveCount(0);

    await again(app);
    await expect(field(app)).toHaveValue(OWN_URL);
    await app.button("Standard verwenden", dialog(app)).click();
    await expect(app.button("Katalog-URL…")).toBeVisible();
    expect(await storedJson(app, "tt.catalogurl.v1")).toBeNull();
    await expect.poll(() => storedJson(app, "tt.dates.v1")).toEqual(DATES);
  });

  test("the same one again changes nothing, and Abbrechen forgets what was typed", async ({
    app,
  }) => {
    await visited(app);
    const before = await cacheOf(app);
    await open(app);
    await expect(app.button("Standard verwenden", dialog(app))).toBeDisabled();
    await save(app).click();
    await expect(dialog(app)).toHaveCount(0);
    await again(app);
    await field(app).fill(OWN_URL);
    await app.button("Abbrechen", dialog(app)).click();
    await expect(dialog(app)).toHaveCount(0);
    await expect(app.button("Katalog-URL…")).toBeFocused();
    await again(app);
    await expect(field(app)).toHaveValue("");
    expect(await cacheOf(app)).toEqual(before);
    await expect(app.toasts.getByText("Katalog-URL gespeichert.")).toHaveCount(
      0,
    );
  });

  test.describe("that brings nothing", () => {
    test.use({ expectedErrors: MISSING });

    test("leaves the user without the old catalog's data, but with their own", async ({
      app,
      context,
      page,
    }) => {
      await visited(app);
      await context.route(`${OWN_URL}**`, (route) => route.abort());
      await open(app);
      await field(app).fill(OWN_URL);
      await refuse(page, { write: ["tt.catalogurl.v1"] });
      await save(app).click();
      await toast(app, REFUSED);
      await expect(
        app.toasts.getByText("Katalog-URL gespeichert."),
      ).toHaveCount(0);
      expect(await storedJson(app, "tt.dates.v1")).toBeNull();
      expect(await storedJson(app, "tt.profiles.v1")).toEqual([PLAN_A]);
    });
  });
});

test.describe("a second tab", () => {
  test("follows mode, address and dates, and an update is said once in each", async ({
    app,
    context,
  }) => {
    await visited(app);
    const other = app.inTab(await context.newPage());
    await other.page.goto("/");
    await other.openSettings("Katalog");
    await serve(context, NEWER);
    await app.page.evaluate(() => dispatchEvent(new Event("online")));
    for (const tab of [app, other])
      for (const news of Object.values(NEWS)) {
        await toast(tab, news);
        await expect(tab.toasts.getByText(news)).toHaveCount(1);
      }
    await app.openSettings("Katalog");
    await mode(app, "Ignorieren");
    await expect(other.tab("Ignorieren")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(other.page.getByText("Rückmeldung")).toHaveCount(0);
  });

  test("a download still under way there installs nothing once the catalog is ignored here", async ({
    app,
    context,
  }) => {
    await app.open({
      profiles: [PLAN_A],
      raw: { "tt.catalogmode.v1": '"auto"' },
    });
    await catalogRead(app);
    const other = app.inTab(await context.newPage());
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    await serve(context, NEWER);
    await other.page.route("**/catalog/index.json", async (route) => {
      await held;
      await route.fallback();
    });
    const waiting = other.page.waitForRequest("**/catalog/index.json");
    await other.page.goto("/");
    await waiting;
    await app.openSettings("Katalog");
    await mode(app, "Ignorieren");
    await expect.poll(() => cacheOf(app)).toEqual({ index: null, files: {} });
    const answered = other.page.waitForResponse("**/catalog/index.json");
    release();
    await (await answered).finished();
    await other.openSettings("Katalog");
    await expect(other.tab("Ignorieren")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(await cacheOf(app)).toEqual({ index: null, files: {} });
  });

  test("leaves a mode here that could not be stored when it changes something else", async ({
    app,
    context,
    page,
  }) => {
    await visited(app);
    const other = app.inTab(await context.newPage());
    await other.page.goto("/");
    await app.openSettings("Katalog");
    await refuse(page, { write: ["tt.catalogmode.v1"] });
    await mode(app, "Einfrieren");
    await toast(app, REFUSED);
    await other.openSettings("Eigene Dateien");
    await other.upload(
      other.button("Termine laden…"),
      file("termine.json", OWN_DATES),
    );
    await section(app, "Eigene Dateien");
    await expect(app.button(/^Katalog-Termine verwenden/)).toBeVisible();
    await section(app, "Katalog");
    await expect(app.tab("Einfrieren")).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
});
