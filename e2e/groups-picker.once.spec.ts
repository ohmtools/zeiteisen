import type { Locator } from "@playwright/test";

import { expect, test, WITHOUT_MOTION, type App } from "./app";
import {
  CATALOG,
  profile,
  subject,
  SUBJECTS,
  timetable,
  type Profile,
  type Subject,
} from "./data";
import {
  bme1,
  BME1_CLASSES,
  expectNames,
  nameField,
  openProfiles,
  storedProfiles,
} from "./groups";

test.use(WITHOUT_MOTION);

const file = (name: string, subjects: Subject[]) => ({
  name: `${name}.timetable`,
  text: JSON.stringify(subjects),
});
const OTHER = [subject("TI", {})];

/** One alone would be a first visit. */
const EMPTY = [profile("Plan A"), profile("Plan B")];

const openAdd = async (app: App, ...profiles: Profile[]) => {
  await app.open({ profiles });
  await app.openPanel("Gruppen");
  await app.button("Stundenpläne hinzufügen").first().click();
  await expect(app.button("Hinzufügen", app.dialog)).toBeVisible();
};

/** The rows with what stands below their name */
const rows = (app: App) => app.dialog.getByRole("listitem");
const box = (within: Locator) => within.getByRole("checkbox");
const add = (app: App) => app.button("Hinzufügen", app.dialog);
const uploadButton = (app: App) => app.button("Datei hochladen…", app.dialog);

const held = async (app: App, at = 0) =>
  (await storedProfiles(app))[at].timetables;

test.describe("with a catalog", () => {
  test.use({
    catalog: {
      ...CATALOG,
      "timetables/Frei.timetable": OTHER,
    },
  });

  test("the catalog stands folder by folder, then the other profiles", async ({
    app,
  }) => {
    await openAdd(app, profile("Plan A"), profile("Plan B", [bme1([0, 1])]));
    await expect(app.dialog.getByRole("heading", { level: 3 })).toHaveText([
      "Katalog",
      "Katalog · EI",
      "Aus anderen Profilen",
    ]);
    await expect(rows(app)).toHaveText([
      "FreiKatalog",
      "BEI3Katalog",
      "BEI5Katalog",
      "BME1Kopie aus „Plan B“ · 2 von 9 gewählt",
    ]);
    await expect(add(app)).toBeDisabled();
    await box(rows(app).nth(1)).click();
    await box(rows(app).nth(3)).click();
    await add(app).click();
    await expect(
      app.toasts.getByText("2 Stundenpläne hinzugefügt."),
    ).toBeVisible();
    await expect(app.dialog).toHaveCount(0);
    const [bei3, copy] = await held(app);
    expect(bei3).toEqual(
      timetable("BEI3", SUBJECTS, {
        origin: { kind: "catalog", path: "EI/BEI3.timetable" },
      }),
    );
    expect(copy).toEqual(bme1([0, 1]));
  });

  test("the search looks at names; its field is named and hinted", async ({
    app,
  }) => {
    await openAdd(app, ...EMPTY);
    const search = app.dialog.getByRole("searchbox", {
      name: "Stundenplan suchen",
    });
    await expect(search).toHaveAttribute(
      "placeholder",
      "Stundenplan suchen, z. B. BEI5",
    );
    await search.fill(" bei5 ");
    await expect(rows(app)).toHaveText(["BEI5Katalog"]);
    await search.fill("katalog");
    await expect(rows(app)).toHaveCount(0);
  });

  test("what was picked stays picked while something else is searched", async ({
    app,
  }) => {
    await openAdd(app, ...EMPTY);
    await app.dialog.getByRole("checkbox", { name: "BEI3" }).click();
    await app.dialog.getByRole("searchbox").fill("bei5");
    await app.dialog.getByRole("checkbox", { name: "BEI5" }).click();
    await add(app).click();
    await expect(app.dialog).toHaveCount(0);
    expect((await held(app)).map((one) => one.name)).toEqual(["BEI3", "BEI5"]);
  });

  test("an empty one and uploads stand first and stay in sight whatever is searched", async ({
    app,
  }) => {
    await openAdd(app, ...EMPTY);
    await app.dialog.getByRole("searchbox").fill("bei5");
    await app.button("Leerer Stundenplan", app.dialog).click();
    await app.upload(uploadButton(app), file("Hoch", BME1_CLASSES));
    await expect(rows(app)).toHaveText([
      "Neuer StundenplanLeer, zum Selbstbefüllen",
      "HochHochgeladene Datei",
      "BEI5Katalog",
    ]);
    await expect(box(rows(app).nth(0))).toBeChecked();
    await expect(box(rows(app).nth(1))).toBeChecked();
    await add(app).click();
    await expect(app.dialog).toHaveCount(0);
    expect(await held(app)).toEqual([
      timetable("Neuer Stundenplan", []),
      timetable("Hoch", BME1_CLASSES),
    ]);
  });

  test("the same content is offered once, whatever its name", async ({
    app,
  }) => {
    await openAdd(
      app,
      profile("Plan A", [timetable("Meiner", OTHER)]),
      profile("Plan B", [timetable("Kopie", SUBJECTS)]),
    );
    const free = rows(app).filter({ hasText: "Frei" });
    await expect(free).toHaveText("FreiSchon im Profil");
    await expect(box(free)).toBeDisabled();
    await expect(box(free)).not.toBeChecked();
    const copy = box(rows(app).filter({ hasText: "Kopie" }));
    const bei3 = box(rows(app).filter({ hasText: "BEI3" }));
    await bei3.click();
    await expect(copy).toBeDisabled();
    await bei3.click();
    await expect(copy).toBeEnabled();
    await copy.click();
    await expect(bei3).toBeDisabled();
  });

  test("a name that is taken is counted up, and the row says it before", async ({
    app,
  }) => {
    await openAdd(app, profile("Plan A", [timetable("bei3", OTHER)]));
    const row = rows(app).filter({ hasText: "BEI3" });
    await expect(row).toHaveText("BEI3Katalog");
    await box(row).click();
    await expect(row).toHaveText("BEI3Katalog · wird hinzugefügt als „BEI3 2“");
    await add(app).click();
    await expect(
      app.toasts.getByText("1 Stundenplan hinzugefügt."),
    ).toBeVisible();
    expect((await held(app)).map((one) => one.name)).toEqual([
      "bei3",
      "BEI3 2",
    ]);
  });

  test("a new profile starts with what is picked, everything on", async ({
    app,
  }) => {
    await app.open({ profiles: [profile("Plan A", [bme1()])] });
    await openProfiles(app, "Plan A");
    await app.button("Neues Profil", app.dialog).click();
    await expect(
      app.dialog.getByText(
        "Wähle die Stundenpläne, mit denen das neue Profil startet. Es bekommt von jedem eine eigene Kopie.",
      ),
    ).toBeVisible();
    await expect(rows(app).filter({ hasText: "BME1" })).toHaveText(
      "BME1Kopie aus „Plan A“ · 5 von 9 gewählt",
    );
    await app.dialog.getByRole("checkbox", { name: "BEI5" }).click();
    await nameField(app).fill("Neu");
    await nameField(app).press("Enter");
    await expect(app.dialog).toHaveCount(0);
    await expectNames(app, ["Plan A", "Neu"]);
    expect((await held(app, 1)).map((one) => one.name)).toEqual(["BEI5"]);
  });

  test("the dialog starts afresh each time", async ({ app }) => {
    await openAdd(app, ...EMPTY);
    await app.dialog.getByRole("checkbox", { name: "BEI3" }).click();
    await app.dialog.getByRole("searchbox").fill("x");
    await app.button("Leerer Stundenplan", app.dialog).click();
    await app.button("Abbrechen", app.dialog).click();
    await expect(app.dialog).toHaveCount(0);
    await app.button("Stundenpläne hinzufügen").first().click();
    await expect(rows(app)).toHaveText([
      "FreiKatalog",
      "BEI3Katalog",
      "BEI5Katalog",
    ]);
    await expect(
      app.dialog.getByRole("checkbox", { checked: true }),
    ).toHaveCount(0);
    await expect(app.dialog.getByRole("searchbox")).toHaveValue("");
  });

  test("offline it says why nothing of the catalog is there; own files work", async ({
    app,
    context,
  }) => {
    await app.open({ profiles: EMPTY });
    await app.openPanel("Gruppen");
    // Cut off while it loads, a part of the app would complain in the console.
    await app.page.waitForLoadState("networkidle");
    await context.setOffline(true);
    await app.button("Stundenpläne hinzufügen").first().click();
    await expect(
      app.toasts.getByText(
        "Du bist offline. Stundenpläne aus dem Katalog erscheinen erst wieder, wenn du online bist.",
      ),
    ).toBeVisible();
    await expect(
      app.dialog.getByText("Katalog nicht erreichbar", { exact: true }),
    ).toBeVisible();
    await expect(
      app.dialog.getByText(
        "Noch keine Stundenpläne zur Auswahl. Lade hier einen hoch.",
      ),
    ).toBeVisible();
    await app.upload(uploadButton(app), file("Hoch", OTHER));
    await add(app).click();
    await expect(app.dialog).toHaveCount(0);
    await context.setOffline(false);
    await app.button("Stundenpläne hinzufügen").first().click();
    await expect(rows(app).filter({ hasText: "BEI5" })).toBeVisible();
    await expect(app.dialog.getByText("Katalog nicht erreichbar")).toHaveCount(
      0,
    );
  });

  test("a file of the catalog that does not come: the dialog stays, with what was picked", async ({
    app,
    context,
  }) => {
    await context.route("**/BEI5.timetable*", (route) =>
      route.fulfill({ json: OTHER }),
    );
    await openAdd(app, ...EMPTY);
    await app.dialog.getByRole("checkbox", { name: "BEI5" }).click();
    await add(app).click();
    await expect(
      app.toasts.getByText(
        "EI/BEI5.timetable konnte nicht aus dem Katalog geladen werden.",
      ),
    ).toBeVisible();
    await expect(
      app.dialog.getByRole("checkbox", { name: "BEI5" }),
    ).toBeChecked();
    await expect(add(app)).toBeEnabled();
    expect(await held(app)).toEqual([]);
  });

  test("one file comes, the other does not: what came is added", async ({
    app,
    context,
  }) => {
    await context.route("**/BEI5.timetable*", (route) =>
      route.fulfill({ json: OTHER }),
    );
    await openAdd(app, ...EMPTY);
    await app.dialog.getByRole("checkbox", { name: "BEI5" }).click();
    await app.dialog.getByRole("checkbox", { name: "BEI3" }).click();
    await add(app).click();
    await expect(app.dialog).toHaveCount(0);
    await expect(
      app.toasts.getByText("1 Stundenplan hinzugefügt."),
    ).toBeVisible();
    await expect(app.toasts.getByText(/^EI\/BEI5\.timetable/)).toBeVisible();
    expect((await held(app)).map((one) => one.name)).toEqual(["BEI3"]);
  });

  test("closing while a file still loads adds nothing afterwards", async ({
    app,
    context,
  }) => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    let served = () => {};
    const done = new Promise<void>((resolve) => (served = resolve));
    await context.route("**/BEI5.timetable*", async (route) => {
      await gate;
      await route.fulfill({ json: CATALOG["timetables/EI/BEI5.timetable"] });
      served();
    });
    await openAdd(app, ...EMPTY);
    await app.dialog.getByRole("checkbox", { name: "BEI5" }).click();
    await add(app).click();
    await expect(add(app)).toBeDisabled();
    await app.button("Abbrechen", app.dialog).click();
    await expect(app.dialog).toHaveCount(0);
    release();
    await done;
    await app.button("Stundenpläne hinzufügen").first().click();
    await expect(rows(app)).toHaveCount(3);
    expect(await held(app)).toEqual([]);
  });
});

test.describe("a catalog that is slow", () => {
  test("says that it loads, then offers what came", async ({
    app,
    context,
  }) => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    await context.route("**/catalog/index.json*", async (route) => {
      await gate;
      await route.fallback();
    });
    await app.open({ profiles: EMPTY });
    await app.openPanel("Gruppen");
    await app.button("Stundenpläne hinzufügen").first().click();
    await expect(app.dialog.getByText("Katalog wird geladen…")).toBeVisible();
    release();
    await expect(
      app.dialog.getByText(
        "Noch keine Stundenpläne zur Auswahl. Lade hier einen hoch.",
      ),
    ).toBeVisible();
  });
});

test.describe("a catalog that does not answer", () => {
  test.use({
    catalog: CATALOG,
    expectedErrors: /interactive-widget|status of 503/,
  });

  test("that the catalog cannot be reached is said to a screen reader, also when it is asked again in vain", async ({
    app,
    page,
    context,
  }) => {
    let answer = Promise.resolve();
    await context.route("**/catalog/**", async (route) => {
      await answer;
      await route.fulfill({ status: 503 });
    });
    await app.open({
      profiles: EMPTY,
      catalogUrl: "https://plan.example.org/catalog/",
    });
    await app.openPanel("Gruppen");
    await app.button("Stundenpläne hinzufügen").first().click();
    const said = (text: string) =>
      page.getByRole("status").filter({ hasText: text });
    await expect(said("Katalog nicht erreichbar")).toHaveCount(1);
    let give = () => {};
    answer = new Promise((done) => (give = done));
    await app.button("Erneut versuchen", app.dialog).click();
    // What does not change is not said again.
    await expect(said("Katalog wird geladen…")).toHaveCount(1);
    give();
    await expect(said("Katalog nicht erreichbar")).toHaveCount(1);
  });

  test("the app's own one missing is no error: a site may have none", async ({
    app,
    context,
  }) => {
    await context.route("**/catalog/**", (route) =>
      route.fulfill({ status: 503 }),
    );
    await openAdd(app, ...EMPTY);
    await expect(
      app.dialog.getByText(
        "Noch keine Stundenpläne zur Auswahl. Lade hier einen hoch.",
      ),
    ).toBeVisible();
    await expect(app.dialog.getByText("Katalog nicht erreichbar")).toHaveCount(
      0,
    );
  });

  test("one of the user's own is asked again with “Erneut versuchen”", async ({
    app,
    context,
  }) => {
    let down = true;
    await context.route("**/catalog/**", (route) =>
      down ? route.fulfill({ status: 503 }) : route.fallback(),
    );
    await app.open({
      profiles: EMPTY,
      catalogUrl: "https://plan.example.org/catalog/",
    });
    await app.openPanel("Gruppen");
    await app.button("Stundenpläne hinzufügen").first().click();
    await expect(
      app.dialog.getByText(
        "Du bist offline oder der Katalog antwortet gerade nicht. Eigene Dateien funktionieren weiterhin.",
      ),
    ).toBeVisible();
    down = false;
    await app.button("Erneut versuchen", app.dialog).click();
    await expect(
      app.dialog.getByRole("checkbox", { name: "BEI5" }),
    ).toBeVisible();
    await expect(app.dialog.getByText("Katalog nicht erreichbar")).toHaveCount(
      0,
    );
  });
});

test.describe("uploads", () => {
  test("a broken file says why, a good one beside it is taken", async ({
    app,
  }) => {
    await openAdd(app, ...EMPTY);
    const bad = { ...subject("MA3", {}), kind: ["XY"] };
    await app.upload(
      uploadButton(app),
      { name: "Kaputt.timetable", text: "{" },
      { name: "Falsch.timetable", text: JSON.stringify([bad]) },
      file("Gut", OTHER),
    );
    await expect(app.dialog.getByText(/^Kaputt\.timetable: /)).toBeVisible();
    await expect(app.dialog.getByText(/^Falsch\.timetable: /)).toBeVisible();
    await expect(app.dialog.getByText(/\[0\] \("MA3"\)\.kind/)).toBeVisible();
    await expect(box(rows(app).filter({ hasText: "Gut" }))).toBeChecked();
    await app.upload(uploadButton(app), file("Gut 2", [subject("Z", {})]));
    await expect(app.dialog.getByText(/^Kaputt\.timetable: /)).toHaveCount(0);
  });

  test("two files with the same content: the second is there but not picked", async ({
    app,
  }) => {
    await openAdd(app, ...EMPTY);
    await app.upload(
      uploadButton(app),
      file("Eins", OTHER),
      file("Zwei", OTHER),
    );
    await expect(box(rows(app).nth(0))).toBeChecked();
    await expect(box(rows(app).nth(1))).not.toBeChecked();
    await expect(box(rows(app).nth(1))).toBeDisabled();
  });

  test("several empty ones are counted", async ({ app }) => {
    await openAdd(app, ...EMPTY);
    await app.button("Leerer Stundenplan", app.dialog).click();
    await app.button("Leerer Stundenplan", app.dialog).click();
    await expect(rows(app).nth(1)).toHaveText(
      "Neuer StundenplanLeer, zum Selbstbefüllen · wird hinzugefügt als „Neuer Stundenplan 2“",
    );
  });
});

test("the dialog closes when another tab locks or changes the profile it is for", async ({
  app,
  context,
}) => {
  await openAdd(app, profile("Plan A"), profile("Plan B"));
  const other = app.inTab(await context.newPage());
  await other.page.goto("/");
  await other.button("Profil gegen Änderungen sperren").click();
  await expect(app.dialog).toHaveCount(0);
  await other.button("Profil für Änderungen entsperren").click();
  await expect(app.button("Profil gegen Änderungen sperren")).toBeVisible();
  await expect(app.dialog).toHaveCount(0);
});

test("a search that finds nothing says so to a screen reader, whose focus is in the field", async ({
  app,
  page,
}) => {
  const said = page
    .getByRole("status")
    .or(page.getByRole("alert"))
    .filter({ hasText: "Nichts gefunden" });
  await openAdd(app, profile("Plan A", [bme1()]), profile("Plan B", [bme1()]));
  await app.dialog.getByRole("searchbox").fill("gibt es nicht");
  await expect(app.dialog.getByText("Nichts gefunden")).toBeVisible();
  await expect.soft(said).toHaveCount(1);
  await app.button("Abbrechen", app.dialog).click();
  await app.button("Kategorie 2 öffnen").click();
  await page
    .getByRole("searchbox", { name: "Fach suchen" })
    .fill("gibt es nicht");
  await expect(page.getByText("Nichts gefunden")).toBeVisible();
  await expect(said).toHaveCount(1);
});

test("the line under an empty timetable is right German", async ({ app }) => {
  await openAdd(app, ...EMPTY);
  await app.button("Leerer Stundenplan", app.dialog).click();
  await expect(app.dialog).toContainText("Neuer Stundenplan");
  // "zum Selbstbefüllen": what follows "zum" is one noun.
  await expect(app.dialog).not.toContainText("zum selbst Befüllen");
});

test("offline a press on “Erneut versuchen” is answered", async ({
  app,
  page,
  context,
}) => {
  await openAdd(app, ...EMPTY);
  await page.waitForLoadState("networkidle");
  await context.setOffline(true);
  const warnings = app.toasts.getByText(/^Du bist offline/);
  await expect(warnings).toHaveCount(1);
  await app.button("Erneut versuchen", app.dialog).click();
  await expect(warnings).toHaveCount(2);
});
