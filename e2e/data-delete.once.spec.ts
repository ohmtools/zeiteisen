import { expect, test, type App } from "./app";
import { DATES, LOCATIONS, type Stored } from "./data";
import {
  DEGREE_FILES,
  FULL,
  FULL_BACKUP,
  MISSING,
  PLAN_A,
  popup,
  refuse,
} from "./data-tools";
import { storage } from "./start";

const PARTS = {
  Profile: ["tt.profiles.v1", "tt.active.v1"],
  Notizen: ["tt.notes.v1"],
  "Termine, Standorte und Studiengänge": [
    "tt.dates.v1",
    "tt.sources.v1",
    "tt.locations.v1",
    "tt.degrees.v1",
  ],
  "Katalog-Zwischenspeicher": ["tt.catalog.v1"],
  Einstellungen: [
    "tt.catalogmode.v1",
    "tt.catalogurl.v1",
    "tt.ioshint.v1",
    "tt.catalog.v1",
  ],
};

const EVERYTHING = {
  "tt.profiles.v1": JSON.stringify([PLAN_A]),
  "tt.active.v1": '"Plan A"',
  "tt.dates.v1": JSON.stringify(DATES),
  "tt.sources.v1": '{"dates":null,"datesManual":true}',
  "tt.locations.v1": JSON.stringify(LOCATIONS),
  "tt.degrees.v1": JSON.stringify(DEGREE_FILES),
  "tt.catalog.v1":
    '{"index":null,"files":{"locations.json":{"hash":"kept","data":{"locations":[]}}}}',
  "tt.catalogmode.v1": '"ignore"',
  "tt.catalogurl.v1": '"https://catalog.example.org/catalog/"',
  "tt.ioshint.v1": "shown",
  "tt.notes.v1": '"Übungsblatt 3"',
  "tt.width.notes.v1": "400",
  "tt.other": "x",
};
const STORED: Stored = { dates: null, raw: EVERYTHING };

const dialog = (app: App) => popup(app, "Daten löschen");

const choose = async (app: App, ...parts: string[]) => {
  await app.openSettings("Sicherung");
  await app.button("Daten löschen…").click();
  for (const part of parts)
    await dialog(app)
      .getByRole("checkbox", { name: new RegExp(`^${part}`) })
      .click();
};

// Nothing answers: what is gone stays gone.
test.use({ catalog: null, expectedErrors: MISSING });

for (const [part, keys] of Object.entries(PARTS))
  test(`“${part}” deletes its keys and leaves every other as it is`, async ({
    app,
    page,
  }) => {
    await app.open(STORED);
    await choose(app, part);
    const loaded = page.waitForEvent("load");
    await app.button("Löschen", dialog(app)).click();
    await loaded;
    await expect(page.getByRole("main")).toBeVisible();
    const left = await storage(page);
    for (const [key, text] of Object.entries(EVERYTHING))
      if (key === "tt.profiles.v1" && part !== "Profile")
        expect(JSON.parse(left[key])).toEqual([PLAN_A]);
      else if (keys.includes(key))
        expect(left[key], `${key} is gone`).not.toBe(text);
      else expect(left[key], `${key} stays`).toBe(text);
  });

test("everything chosen empties the storage, also of what no part names", async ({
  app,
  page,
}) => {
  await app.open(STORED);
  await choose(app);
  const boxes = dialog(app).getByRole("checkbox");
  await expect(boxes).toHaveCount(6);
  const all = dialog(app).getByText(
    "Alles ausgewählt: Dieses Gerät vergisst die App wie vor dem ersten Besuch.",
  );
  await expect(all).toHaveCount(0);
  for (const box of await boxes.all()) {
    await expect(box).not.toBeChecked();
    await box.click();
  }
  await expect(all).toBeVisible();
  await app.button("Löschen", dialog(app)).click();
  await expect(
    page.getByRole("heading", { name: "Willkommen bei Zeiteisen" }),
  ).toBeVisible();
  const left = await storage(page);
  expect(left["tt.other"]).toBeUndefined();
  expect(left["tt.width.notes.v1"]).toBeUndefined();
  expect(JSON.stringify(left)).not.toContain("Übungsblatt");
});

test("a browser that refuses to delete is named, and all of it stays", async ({
  app,
  page,
}) => {
  await app.open(STORED);
  await choose(app, "Profile", "Notizen");
  const before = await storage(page);
  await refuse(page, { remove: ["tt.notes.v1"] });
  await app.button("Löschen", dialog(app)).click();
  await expect(
    app.toasts.getByText("Dein Browser hat das Löschen abgelehnt."),
  ).toBeVisible();
  await expect(app.block("PHY SU")).toBeVisible();
  expect(await storage(page)).toEqual(before);
});

test("a refused deletion reloads nothing and leaves the choice standing", async ({
  app,
  page,
}) => {
  await app.open(STORED);
  await choose(app, "Notizen");
  await refuse(page, { remove: ["tt.notes.v1"] });
  await app.button("Löschen", dialog(app)).click();
  await expect(
    app.toasts.getByText("Dein Browser hat das Löschen abgelehnt."),
  ).toBeVisible();
  await expect(
    dialog(app).getByRole("checkbox", { name: /^Notizen/ }),
  ).toBeChecked();
  expect(await app.stored("tt.notes.v1")).toBe('"Übungsblatt 3"');
});

test("what still cannot be stored afterwards stays in this tab, and the app says so again", async ({
  app,
  page,
}) => {
  await app.open(STORED);
  await refuse(page, { write: ["tt.profiles.v1"] });
  const refused = app.toasts.getByText(
    "Dein Browser hat das Speichern abgelehnt",
  );
  await app.button("Profil gegen Änderungen sperren").click();
  await expect(refused).toHaveCount(1);
  await expect(refused, "it goes by itself").toHaveCount(0, {
    timeout: 15_000,
  });
  await choose(app, "Notizen");
  await app.button("Löschen", dialog(app)).click();
  await expect(refused).toHaveCount(1);
  await expect(dialog(app)).toHaveCount(0);
  expect(await app.stored("tt.notes.v1")).toBeNull();
  await page.keyboard.press("Escape");
  await expect(app.button("Profil für Änderungen entsperren")).toBeVisible();
  await expect(app.notes).toHaveValue("");
});

test("one can save first, and the choice starts empty each time", async ({
  app,
}) => {
  await app.open(FULL);
  await choose(app, "Profile", "Notizen");
  const first = await app.download(
    app.button("Erst aktuelle Sicherung speichern", dialog(app)),
  );
  expect(JSON.parse(first.text)).toEqual(FULL_BACKUP);
  await app.button("Abbrechen", dialog(app)).click();
  await expect(dialog(app)).toHaveCount(0);
  await expect(app.button("Daten löschen…")).toBeFocused();
  await app.button("Daten löschen…").click();
  await expect(
    dialog(app).getByRole("checkbox", { checked: true }),
  ).toHaveCount(0);
  await expect(app.button("Löschen", dialog(app))).toBeDisabled();
});

test.describe("the offline app files", () => {
  test.use({ serviceWorkers: "allow", catalog: {} });

  const cached = (app: App) =>
    app.page.evaluate(async () => {
      let files = 0;
      for (const name of await caches.keys())
        files += (await (await caches.open(name)).keys()).length;
      return files;
    });

  test("go alone and leave the data, and the app starts offline again afterwards", async ({
    app,
    page,
    context,
  }) => {
    await app.open(FULL);
    await page.evaluate(() => navigator.serviceWorker.ready);
    const other = app.inTab(await context.newPage());
    await other.page.goto("/");
    await expect(other.block("PHY SU")).toBeVisible();
    await expect.poll(() => cached(app)).toBeGreaterThan(5);
    const files = await cached(app);

    await choose(app, "Offline-App-Dateien");
    const loaded = page.waitForEvent("load");
    await app.button("Löschen", dialog(app)).click();
    await loaded;
    await expect(app.block("PHY SU")).toBeVisible();
    await expect.poll(() => cached(app)).toBeGreaterThanOrEqual(files - 5);
    // Not `ready`: with the second tab open it never comes in Chromium.
    await expect
      .poll(() =>
        page.evaluate(
          async () =>
            (await navigator.serviceWorker.getRegistration())?.active?.state,
        ),
      )
      .toBe("activated");
    await context.setOffline(true);
    await page.reload();
    await expect(app.block("PHY SU")).toBeVisible();
  });

  for (const [locale, settings, section, open, part, reason] of [
    [
      "de-DE",
      "Einstellungen",
      "Sicherung",
      "Daten löschen…",
      "Offline-App-Dateien",
      "Gerade bist du offline",
    ],
    [
      "en-US",
      "Settings",
      "Backup",
      "Delete data…",
      "Offline app files",
      "You are offline",
    ],
  ])
    test.describe(locale, () => {
      test.use({ locale });

      test("cannot be chosen while the device is offline, and the text below says why", async ({
        app,
        page,
        context,
      }) => {
        await app.open(FULL);
        await app.button(settings).click();
        await app
          .button(section, page.getByRole("navigation", { name: settings }))
          .click();
        await app.button(open).click();
        const box = page.getByRole("checkbox", { name: part });
        await box.click();
        await expect(box).toBeChecked();
        await expect(page.getByText(reason)).toHaveCount(0);

        await context.setOffline(true);
        await expect(box).toBeDisabled();
        await expect(box).not.toBeChecked();
        await expect(page.getByText(reason)).toBeVisible();

        await context.setOffline(false);
        await expect(box).toBeEnabled();
        await expect(box).not.toBeChecked();
        await expect(page.getByText(reason)).toHaveCount(0);
      });
    });
});
