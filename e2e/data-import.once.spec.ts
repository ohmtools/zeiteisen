import type { BrowserContext } from "@playwright/test";

import { expect, test, type App } from "./app";
import {
  CATALOG,
  profile,
  subject,
  SUBJECTS,
  timetable,
  weekly,
  type Profile,
  type Stored,
} from "./data";
import {
  catalogRead,
  file,
  importDialog,
  linkTo,
  MISSING,
  openImport,
  PLAN_A,
  refuse,
  serve,
  storedJson,
} from "./data-tools";

const BEI5 = CATALOG["timetables/EI/BEI5.timetable"] as typeof SUBJECTS;
const LOST = [subject("LOS", { repeat: weekly("friday", "A", "08:00–09:30") })];
const BEFORE = profile("Vorher", [timetable("Alt", [subject("ALT", {})])]);

const linkField = (app: App) =>
  importDialog(app).getByLabel("Link", { exact: true });
const nameField = (app: App) =>
  importDialog(app).getByLabel("Name", { exact: true });
const next = (app: App) => app.button("Weiter", importDialog(app));
const confirm = (app: App) => app.button("Importieren", importDialog(app));
const rows = (app: App) => importDialog(app).getByRole("checkbox");
const upload = (app: App) => app.button("Dateien hochladen", importDialog(app));

const profilesOf = async (app: App) =>
  (await storedJson(app, "tt.profiles.v1")) as Profile[];
const toast = (app: App, text: string | RegExp) =>
  expect(app.toasts.getByText(text)).toBeVisible();

const review = async (app: App, link: string, stored: Stored = {}) => {
  await app.open({ profiles: [BEFORE], ...stored });
  await catalogRead(app);
  await openImport(app, stored.profiles?.[0].name ?? "Vorher");
  await linkField(app).fill(link);
  await linkField(app).press("Enter");
  await expect(nameField(app)).toBeVisible();
};

/** The catalog lists them all, but this file does not come. */
const without = (context: BrowserContext, path: string) =>
  context.route(`**/catalog/${path}`, (route) => route.abort());

test.use({ catalog: CATALOG, expectedErrors: MISSING });

test.describe("a link", () => {
  test("may be pasted with the text around it", async ({ app }) => {
    await app.open({ profiles: [BEFORE] });
    await openImport(app, "Vorher");
    await expect(linkField(app)).toBeFocused();
    await expect(next(app)).toBeDisabled();
    await linkField(app).fill(
      `Schau mal: „${linkTo(SUBJECTS, BEI5)}“, bis morgen!`,
    );
    await expect(
      importDialog(app).getByText("Link mit 2 Stundenplänen erkannt"),
    ).toBeVisible();
    await next(app).click();
    await expect(rows(app)).toHaveCount(2);
  });

  test("that is none is refused at its field, until something else is typed", async ({
    app,
  }) => {
    await app.open({ profiles: [BEFORE] });
    await openImport(app, "Vorher");
    await linkField(app).fill("https://zeiteisen.example.org/");
    await expect(importDialog(app).getByText(/erkannt/)).toHaveCount(0);
    await next(app).click();
    await expect(linkField(app)).toHaveAttribute("aria-invalid", "true");
    await expect(linkField(app)).toHaveAccessibleDescription(
      "Kein gültiger Link und keine gültige Profildatei.",
    );
    await linkField(app).fill("x");
    await expect(linkField(app)).not.toHaveAttribute("aria-invalid", "true");
    await expect(
      importDialog(app).getByText(/^Kein gültiger Link/),
    ).toHaveCount(0);
  });

  test("shows where each timetable comes from, by the name it has there", async ({
    app,
  }) => {
    await review(app, linkTo(SUBJECTS, BEI5, LOST), {
      profiles: [profile("Plan A", [timetable("Meiner", SUBJECTS)])],
    });
    const box = (name: string) =>
      importDialog(app).getByRole("checkbox", { name });
    await expect(box("Auf diesem Gerät als „Meiner“")).toBeChecked();
    await expect(box("Im Katalog als „BEI5“")).toBeChecked();
    await expect(box("Stundenplandatei fehlt")).not.toBeChecked();
    await expect(box("Stundenplandatei fehlt")).toBeDisabled();
    await expect(
      importDialog(app).getByText(/^Lass dir die fehlenden Dateien/),
    ).toBeVisible();
    await expect(nameField(app)).toHaveValue("Profil");
    await confirm(app).click();
    await toast(app, "Profil „Profil“ importiert.");
    const [, added] = await profilesOf(app);
    expect(added.timetables.map(({ name }) => name)).toEqual([
      "Meiner",
      "BEI5",
    ]);
  });

  test("brings only what stays ticked, and needs one of them", async ({
    app,
  }) => {
    await review(app, linkTo(SUBJECTS, BEI5));
    await rows(app).first().click();
    await rows(app).last().click();
    await expect(confirm(app)).toBeDisabled();
    await rows(app).last().click();
    await confirm(app).click();
    await toast(app, "Profil „Profil“ importiert.");
    expect(
      (await profilesOf(app))[1].timetables.map(({ name }) => name),
    ).toEqual(["BEI5"]);
    await expect(app.block("MA3")).toHaveCount(0);
  });

  test("can be left for another one, which stands there as it was typed", async ({
    app,
  }) => {
    const link = linkTo(SUBJECTS);
    await review(app, link);
    await rows(app).first().click();
    await app.button("Zurück", importDialog(app)).click();
    await expect(linkField(app)).toBeFocused();
    await expect(linkField(app)).toHaveValue(link);
    await next(app).click();
    await expect(rows(app)).toBeChecked();
    await app
      .button("Abbrechen", importDialog(app))
      .or(app.button("Zurück", importDialog(app)))
      .click();
    await app.page.keyboard.press("Escape");
    await expect(importDialog(app)).toHaveCount(0);
    await openImport(app, "Vorher");
    await expect(linkField(app)).toHaveValue("");
  });

  test("makes a profile of its own name; one that is taken is refused at the field", async ({
    app,
  }) => {
    await review(app, linkTo(SUBJECTS), { profiles: [PLAN_A] });
    await nameField(app).fill(" plan a ");
    await expect(nameField(app)).toHaveAttribute("aria-invalid", "true");
    await expect(nameField(app)).toHaveAccessibleDescription(
      "Es gibt schon ein Profil mit diesem Namen.",
    );
    await expect(confirm(app)).toBeDisabled();
    await nameField(app).fill("Plan B");
    await nameField(app).press("Enter");
    await toast(app, "Profil „Plan B“ importiert.");
    expect(await storedJson(app, "tt.active.v1")).toBe("Plan B");
  });
});

test.describe("a missing timetable", () => {
  test("is found once its file is uploaded, and the focus stays", async ({
    app,
  }) => {
    await review(app, linkTo(LOST));
    await expect(confirm(app)).toBeDisabled();
    await app.upload(upload(app), file("Verloren.timetable", LOST));
    await expect(rows(app)).toHaveAccessibleName(
      "Auf diesem Gerät als „Verloren“",
    );
    await expect(rows(app)).toBeChecked();
    await expect(upload(app)).toBeFocused();
    await expect(
      importDialog(app).getByText(/^Lass dir die fehlenden Dateien/),
    ).toHaveCount(0);
    await confirm(app).click();
    await expect(app.toasts.getByText(/importiert\.$/)).toBeVisible();
    const [, added] = await profilesOf(app);
    expect(added.timetables).toMatchObject([
      { name: "Verloren", origin: { kind: "local" } },
    ]);
  });

  test("is not found in another file, which is said", async ({ app }) => {
    await review(app, linkTo(LOST));
    await app.upload(
      upload(app),
      file("Falsch.timetable", SUBJECTS),
      file("Kaputt.timetable", [{ name: 1 }]),
    );
    await toast(app, "„Falsch“ gehört nicht zu diesem Link.");
    await toast(app, "Vielleicht ist es eine andere Fassung des Stundenplans.");
    await toast(
      app,
      "Kaputt.timetable: entspricht nicht dem erwarteten Stundenplan-Format:",
    );
    await expect(confirm(app)).toBeDisabled();
  });

  test("may still be in a catalog that has not answered: nothing is imported without it", async ({
    app,
    context,
    page,
  }) => {
    let release = () => {};
    const held = new Promise<void>((done) => (release = done));
    await context.route("**/catalog/index.json", async (route) => {
      await held;
      await route.fallback();
    });
    await app.open({
      profiles: [profile("Plan A", [timetable("Meiner", BEI5)])],
    });
    await openImport(app, "Plan A");
    await linkField(app).fill(linkTo(SUBJECTS, BEI5));
    await linkField(app).press("Enter");
    await expect(rows(app).first()).toHaveAccessibleName(
      "Katalog wird geladen…",
    );
    await expect(confirm(app)).toBeDisabled();
    await nameField(app).press("Enter");
    await expect(importDialog(app)).toBeVisible();
    release();
    await expect(rows(app).first()).toHaveAccessibleName(
      "Im Katalog als „BEI3“",
    );
    await expect(confirm(app)).toBeEnabled();
    await expect(page.getByText("Stundenplandatei fehlt")).toHaveCount(0);
  });

  test("that the catalog lists but does not deliver is left out, and said", async ({
    app,
    context,
  }) => {
    await without(context, "timetables/EI/BEI5.timetable");
    await review(app, linkTo(SUBJECTS, BEI5));
    await confirm(app).click();
    await toast(app, "1 Stundenplan konnte nicht importiert werden.");
    await toast(app, "Profil „Profil“ importiert.");
    expect((await profilesOf(app))[1].timetables).toHaveLength(1);
  });

  test("leaves no empty profile behind if it was the only one", async ({
    app,
    context,
  }) => {
    await without(context, "timetables/EI/BEI5.timetable");
    await review(app, linkTo(BEI5));
    await confirm(app).click();
    await toast(app, "1 Stundenplan konnte nicht importiert werden.");
    await expect(importDialog(app)).toBeVisible();
    await expect(confirm(app)).toBeEnabled();
    expect(await profilesOf(app)).toHaveLength(1);
  });

  test("may be online while the device is not", async ({ app, context }) => {
    await app.open({ profiles: [BEFORE] });
    await catalogRead(app);
    await context.setOffline(true);
    await openImport(app, "Vorher");
    await linkField(app).fill(linkTo(SUBJECTS));
    await linkField(app).press("Enter");
    await toast(app, /^Einige Stundenpläne fehlen auf diesem Gerät/);
    await expect(rows(app)).toHaveAccessibleName("Stundenplandatei fehlt");
  });

  test("comes from the catalog once the device is online again, also if a request was lost with the connection", async ({
    app,
    context,
  }) => {
    const { "timetables/EI/BEI3.timetable": _, ...older } = CATALOG;
    await serve(context, older);
    await app.open({ profiles: [BEFORE] });
    await catalogRead(app);
    await serve(context, CATALOG);
    await context.setOffline(true);
    let lose = () => {};
    const isLost = new Promise<void>((done) => (lose = done));
    let asked = 0;
    // What is asked now gets no answer; what is asked later does.
    await context.route("**/catalog/index.json", async (route) => {
      if (asked++) return route.fallback();
      await isLost;
      await route.abort();
    });
    await openImport(app, "Vorher");
    await linkField(app).fill(linkTo(SUBJECTS));
    await linkField(app).press("Enter");
    await toast(app, /^Einige Stundenpläne fehlen auf diesem Gerät/);
    await expect.poll(() => asked).toBe(1);
    await context.setOffline(false);
    lose();
    await expect(rows(app)).toHaveAccessibleName(/^Im Katalog als/, {
      timeout: 15_000,
    });
  });

  test("is not promised online where the catalog is ignored", async ({
    app,
    context,
  }) => {
    await app.open({
      profiles: [BEFORE],
      raw: { "tt.catalogmode.v1": '"ignore"' },
    });
    await openImport(app, "Vorher");
    await context.setOffline(true);
    await linkField(app).fill(linkTo(SUBJECTS));
    await linkField(app).press("Enter");
    await expect(rows(app)).toHaveAccessibleName("Stundenplandatei fehlt");
    await expect(app.toasts.getByText(/online verfügbar/)).toHaveCount(0);
  });
});

test.describe("a profile file", () => {
  const choose = (app: App) => app.button("Profildatei wählen…");
  const content = PLAN_A.timetables.map(({ name, origin, subjects }) => ({
    name,
    origin,
    subjects,
  }));

  test("is imported at once, named after its file, under a free name", async ({
    app,
  }) => {
    await app.open({ profiles: [{ ...BEFORE, name: "Von Mia" }] });
    await openImport(app, "Von Mia");
    const [chooser] = await Promise.all([
      app.page.waitForEvent("filechooser"),
      choose(app).click(),
    ]);
    expect(await chooser.element().getAttribute("accept")).toBe(".profile");
    await app.upload(choose(app), file("Von Mia.profile", content));
    await toast(app, "Profil „Von Mia 2“ importiert.");
    expect((await profilesOf(app))[1]).toMatchObject({
      name: "Von Mia 2",
      locked: false,
      timetables: PLAN_A.timetables,
    });
  });

  test("that is none is refused, each time again", async ({ app }) => {
    await app.open({ profiles: [BEFORE] });
    await openImport(app, "Vorher");
    for (const text of ["[{}]", "{", JSON.stringify(SUBJECTS)]) {
      await app.upload(choose(app), file("Kaputt.profile", text));
      await expect(
        importDialog(app).getByText(
          "Kein gültiger Link und keine gültige Profildatei.",
        ),
      ).toBeVisible();
    }
    expect(await profilesOf(app)).toEqual([BEFORE]);
  });

  test("shows in this tab also where it cannot be stored", async ({
    app,
    page,
  }) => {
    await app.open({ profiles: [BEFORE] });
    await openImport(app, "Vorher");
    await refuse(page, { write: ["*"] });
    await app.upload(choose(app), file("Von Mia.profile", content));
    await toast(app, /^Dein Browser hat das Speichern abgelehnt/);
    await expect(app.block("PHY SU")).toBeVisible();
    expect(await profilesOf(app)).toEqual([BEFORE]);
  });

  test.fail(
    "is not told as imported where it cannot be stored",
    async ({ app, page }) => {
      await app.open({ profiles: [BEFORE] });
      await openImport(app, "Vorher");
      await refuse(page, { write: ["*"] });
      await app.upload(choose(app), file("Von Mia.profile", content));
      await expect(app.block("PHY SU")).toBeVisible();
      await toast(app, "Nur in diesem Tab geändert, nicht gespeichert.");
      await expect(app.toasts.getByText(/importiert\.$/)).toHaveCount(0);
    },
  );
});
