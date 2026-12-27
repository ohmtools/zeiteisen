import type { Page } from "@playwright/test";

import { expect, test, WITHOUT_MOTION, type App } from "./app";
import {
  BEI3,
  CATALOG,
  profile,
  subject,
  SUBJECTS,
  timetable,
  weekly,
  type Timetable,
} from "./data";
import {
  bme1,
  BME1_CLASSES,
  expectOn,
  fold,
  openCategory,
  PICKED,
  state,
  storedProfiles,
} from "./groups";
import { NO_ANSWER } from "./start";

test.use(WITHOUT_MOTION);

const open = async (app: App, timetables: Timetable[]) => {
  await app.open({ profiles: [profile("Plan A", timetables)] });
  await app.openPanel("Gruppen");
};

const sectionOf = (page: Page, name: string) =>
  page.getByRole("heading", { name, exact: true, level: 3 });

test("timetables stand by name, digits as numbers, whatever the case", async ({
  app,
  page,
}) => {
  const names = ["BEI10", "b", "BEI9", "a", "Übung", "Ärger"];
  await open(
    app,
    names.map((name) => timetable(name, [])),
  );
  await expect(page.getByRole("heading", { level: 3 })).toHaveText([
    "a",
    "Ärger",
    "b",
    "BEI9",
    "BEI10",
    "Übung",
  ]);
});

test("classes without a group come first, then the categories by size with all their groups", async ({
  app,
  page,
}) => {
  await open(app, [
    timetable("T", [
      subject("B", { group: "3.2" }),
      subject("A", { group: "2.1" }),
      subject("A", { group: "2.2" }),
      subject("C", {}),
    ]),
  ]);
  const rows = page
    .getByRole("group", { name: /^(Termine ohne Gruppe|Kategorie \d+)$/ })
    .filter({ has: page.locator("[aria-pressed]") });
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toHaveAccessibleName("Termine ohne Gruppe");
  await expect(rows.nth(0).getByRole("button")).toHaveText(["Alle Termine"]);
  await expect(rows.nth(0).getByRole("button")).toHaveAccessibleName(
    "Alle Termine ohne Gruppe",
  );
  await expect(rows.nth(1)).toHaveAccessibleName("Kategorie 2");
  await expect(rows.nth(1).getByRole("button")).toHaveText(["1", "2"]);
  await expect(rows.nth(2)).toHaveAccessibleName("Kategorie 3");
  await expect(rows.nth(2).getByRole("button")).toHaveText(["1", "2", "3"]);
  await expect(app.button("3.1")).toBeDisabled();
  await expect(app.button("3.2")).toBeEnabled();
  await expect(app.button("3.3")).toBeDisabled();
});

test("a cell says whether its group is on, off or partly on", async ({
  app,
  page,
}) => {
  await open(app, [bme1([0, 1, 4, 6])]);
  await state(app.button("2.1"), "mixed");
  await state(app.button("2.2"), "false");
  await state(app.button("3.1"), "true");
  await expect(
    page.getByText("2.1 teilweise gewählt", { exact: true }),
  ).toBeVisible();
  await app.button("2.1").click();
  await state(app.button("2.1"), "false");
  await expect(page.getByText(/teilweise gewählt/)).toHaveCount(0);
});

test("several partly picked groups are listed in one line", async ({
  app,
  page,
}) => {
  await open(app, [
    timetable(
      "T",
      [1, 2, 3].flatMap((i) => [
        subject("A", { group: `3.${i}` }),
        subject("B", { group: `3.${i}` }),
      ]),
      { off: [0, 2, 4] },
    ),
  ]);
  await expect(
    page.getByText("3.1, 3.2 und 3.3 teilweise gewählt", { exact: true }),
  ).toBeVisible();
});

test("the switch of a category: all, none, all, and its name says what a press does", async ({
  app,
}) => {
  await open(app, [bme1([0, 1, 2, 4])]);
  const all = app.button("Alle Gruppen in Kategorie 2 wählen");
  const none = app.button("Alle Gruppen in Kategorie 2 abwählen");
  await state(all, "mixed");
  await state(app.button("Alle Gruppen in Kategorie 3 wählen"), "false");
  await all.click();
  await state(none, "true");
  await expectOn(app, [0, 1, 2, 3, 4, 5]);
  await none.click();
  await state(all, "false");
  await expectOn(app, [0]);
});

test("one group alone and the classes without a group have no switch", async ({
  app,
}) => {
  await open(app, [
    timetable("T", [subject("A", {}), subject("B", { group: "2.1" })]),
  ]);
  await expect(app.button("2.1")).toBeVisible();
  await expect(app.button(/^Alle Gruppen in Kategorie/)).toHaveCount(0);
});

test.describe("warnings", () => {
  const several =
    "„TM (Ue)“ und „CAD (Pr)“ in mehreren Gruppen gewählt: 2.1, 2.2. Pro Fach gilt eine Gruppe.";
  const apart = /überschneidet sich nicht mit den anderen gewählten Gruppen/;

  test("a choice that fits has none; each comes and goes with the choice", async ({
    app,
    page,
  }) => {
    await open(app, [bme1()]);
    await expect(app.button("3.1")).toBeVisible();
    await expect(page.getByText(/Pro Fach gilt|überschneidet/)).toHaveCount(0);
    await expect(page.getByText("Noch keine Gruppe gewählt")).toHaveCount(0);

    await app.button("2.2").click();
    await expect(page.getByText(several, { exact: true })).toBeVisible();
    await app.button("2.2").click();
    await expect(page.getByText(several)).toHaveCount(0);

    await app.button("3.3").click();
    await app.button("3.1").click();
    await expect(page.getByText(apart)).toHaveText(
      "„3.3“ überschneidet sich nicht mit den anderen gewählten Gruppen.",
    );
    await app.button("3.3").click();
    await expect(page.getByText(apart)).toHaveCount(0);
    await expect(page.getByText("Noch keine Gruppe gewählt")).toBeVisible();
    await expect(
      page.getByText("Bei „WT (Pr)“ sind alle Termine ausgeschaltet."),
    ).toBeVisible();
  });

  test("everything on, as it comes from the catalog: one line for all subjects", async ({
    app,
    page,
  }) => {
    await open(app, [bme1(BME1_CLASSES.map((_, i) => i))]);
    await expect(page.getByText(/Pro Fach gilt eine Gruppe/)).toHaveText(
      "„TM (Ue)“, „CAD (Pr)“ und „WT (Pr)“ in mehreren Gruppen gewählt: 2.1, 2.2; 3.1, 3.2, 3.3. Pro Fach gilt eine Gruppe.",
    );
  });

  test("classes without a group, all off, are not called a group", async ({
    app,
    page,
  }) => {
    await open(app, [bme1([1, 2, 4, 6])]);
    await expect(
      page.getByText("Alle Termine sind ausgeschaltet.", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Noch keine Gruppe gewählt")).toHaveCount(0);
  });

  test("a half of the semester whose dates are not known", async ({
    app,
    page,
  }) => {
    await open(app, [
      timetable("T", [
        subject("A", { repeat: weekly("monday", "SH1", "08:00–09:30") }),
        subject("B", {}),
      ]),
    ]);
    const half = page.getByText(
      "Zeitraum der Semesterhälfte nicht bekannt: SH1/SH2-Termine stehen in jeder Woche und in der Ansicht „Allgemein“ unter „Sonstige“.",
      { exact: true },
    );
    await expect(half).toBeVisible();
    await openCategory(app, null);
    await fold(app, "A SU").click();
    await page.getByRole("checkbox").click();
    await app.button("Zurück").click();
    await expect(half).toHaveCount(0);
  });

  test("each timetable has its own", async ({ app, page }) => {
    await open(app, [
      bme1(),
      bme1(
        BME1_CLASSES.map((_, i) => i),
        { name: "X" },
      ),
    ]);
    await expect(page.getByText(/Pro Fach gilt eine Gruppe/)).toHaveCount(1);
    const second = (await sectionOf(page, "X").boundingBox())!;
    const line = (await page
      .getByText(/Pro Fach gilt eine Gruppe/)
      .boundingBox())!;
    expect(line.y).toBeGreaterThan(second.y);
  });
});

test.describe("what was partly picked", () => {
  test("comes back when the group is switched on again, also after the panel was closed", async ({
    app,
  }) => {
    await open(app, [bme1([0, 1, 4, 6])]);
    await app.button("2.1").click();
    await expectOn(app, [0, 6]);
    await app.button("Gruppen").click();
    await expect(app.button("2.1")).toHaveCount(0);
    await app.openPanel("Gruppen");
    await app.button("2.1").click();
    await expectOn(app, [0, 1, 4, 6]);
    await state(app.button("2.1"), "mixed");
  });

  test("comes back with the switch of the category", async ({ app }) => {
    await open(app, [bme1([0, 1, 4, 5, 6])]);
    await app.button("Alle Gruppen in Kategorie 2 abwählen").click();
    await expectOn(app, [0, 6]);
    await app.button("Alle Gruppen in Kategorie 2 wählen").click();
    await expectOn(app, [0, 1, 4, 5, 6]);
  });

  test("is forgotten by a reload: the group comes back whole", async ({
    app,
    page,
  }) => {
    await open(app, [bme1([0, 1, 4, 6])]);
    await app.button("2.1").click();
    await expectOn(app, [0, 6]);
    await page.reload();
    await app.openPanel("Gruppen");
    await app.button("2.1").click();
    await expectOn(app, PICKED);
  });

  test("follows a new name of its timetable", async ({ app }) => {
    await open(app, [bme1([0, 1, 4, 6])]);
    await app.button("2.1").click();
    await app.button("BME1 umbenennen oder entfernen").click();
    await app.dialog.getByRole("textbox").fill("Maschinenbau");
    await app.button("Speichern", app.dialog).click();
    await expect(app.dialog).toHaveCount(0);
    await app.button("2.1").click();
    await expectOn(app, [0, 1, 4, 6], "Maschinenbau");
  });

  test("comes back as it was after a class in front was removed", async ({
    app,
  }) => {
    await open(app, [bme1([0, 1, 4, 6])]);
    await app.button("2.1").click();
    await expectOn(app, [0, 6]);
    await openCategory(app, null);
    await fold(app, "TM SU").click();
    await app.button("TM Mo 08:00 · KA.1 bearbeiten").click();
    await app.button("Termin löschen", app.dialog).click();
    await expect(app.dialog).toHaveCount(0);
    await app.button("2.1").click();
    await expectOn(app, [0, 3, 5]);
  });
});

test.describe("the view of a category", () => {
  test("has the category as title, the timetable below it, and a way back", async ({
    app,
    page,
  }) => {
    await open(app, [bme1()]);
    await openCategory(app, 2);
    await expect(page.getByText("BME1", { exact: true })).toBeVisible();
    await expect(app.button("2.1")).toBeVisible();
    await expect(app.button("3.1")).toHaveCount(0);
    await expect(app.button("Stundenpläne hinzufügen")).toHaveCount(0);
    await app.button("Zurück").click();
    await expect(page.getByRole("heading", { name: "Gruppen" })).toBeVisible();
    await expect(app.button("3.1")).toBeVisible();
  });

  test("lists its subjects by name with the groups that are on", async ({
    app,
    page,
  }) => {
    await open(app, [bme1([0, 1, 3, 4, 6])]);
    await openCategory(app, 2);
    const rows = page.getByRole("button", {
      name: /^(TM|CAD) (Ue|Pr)( \d\.\d)*$/,
    });
    await expect(rows).toHaveText([
      /^CAD\s*Pr\s*2\.1$/,
      /^TM\s*Ue\s*2\.1\s*2\.2$/,
    ]);
    await app.button("2.1").click();
    await expect(rows).toHaveText([/^CAD\s*Pr$/, /^TM\s*Ue\s*2\.2$/]);
  });

  test("subjects are found by name and kind; the field proposes one of them", async ({
    app,
    page,
  }) => {
    await open(app, [bme1()]);
    await openCategory(app, 2);
    const search = page.getByRole("searchbox", { name: "Fach suchen" });
    await expect(search).toHaveAttribute(
      "placeholder",
      "Fach suchen, z. B. CAD",
    );
    await search.fill(" tm ");
    await expect(fold(app, "TM Ue")).toBeVisible();
    await expect(fold(app, "CAD Pr")).toHaveCount(0);
    await search.fill("PR");
    await expect(fold(app, "CAD Pr")).toBeVisible();
    await expect(fold(app, "TM Ue")).toHaveCount(0);
    await search.fill("");
    await expect(fold(app, "TM Ue")).toBeVisible();
  });

  test("a subject shows its classes, one line each, and switches them one by one", async ({
    app,
    page,
  }) => {
    await open(app, [bme1()]);
    await openCategory(app, 2);
    await fold(app, "TM Ue").click();
    await expect(fold(app, "TM Ue")).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText("Gruppe 2.1", { exact: true })).toBeVisible();
    await expect(page.getByRole("checkbox")).toHaveCount(2);
    const friday = page.getByRole("checkbox", { name: "Fr 08:00 · KA.3" });
    await expect(friday).toBeChecked();
    await friday.click();
    await expect(friday).not.toBeChecked();
    await expectOn(app, [0, 1, 4, 6]);
    await state(app.button("2.1"), "mixed");
    await expect(page.getByText("2.1 teilweise gewählt")).toBeVisible();
    await friday.click();
    await expectOn(app, PICKED);
  });

  test("groups without a class on stand behind a button that counts them", async ({
    app,
    page,
  }) => {
    await open(app, [bme1()]);
    await openCategory(app, 3);
    await fold(app, "WT Pr").click();
    await expect(page.getByRole("checkbox")).toHaveCount(1);
    await app.button("Andere Gruppen anzeigen · 2").click();
    await expect(page.getByRole("checkbox")).toHaveCount(3);
    await app.button("Andere Gruppen ausblenden").click();
    await expect(page.getByRole("checkbox")).toHaveCount(1);
  });

  test("a subject in two groups says so, and “Nur diese” picks one", async ({
    app,
    page,
  }) => {
    await open(app, [bme1([0, 1, 3, 4, 6])]);
    await openCategory(app, 2);
    await fold(app, "TM Ue").click();
    const hint = page.getByText(
      "In mehreren Gruppen gewählt. Pro Fach gilt eine Gruppe.",
      { exact: true },
    );
    await expect(hint).toBeVisible();
    await expect(app.button("Nur diese")).toHaveCount(2);
    await app.button("Nur diese").nth(0).click();
    await expect(hint).toHaveCount(0);
    await expectOn(app, [0, 1, 4, 6]);
  });

  test("a subject with everything off says so and shows all its groups", async ({
    app,
    page,
  }) => {
    await open(app, [bme1([0, 4, 6])]);
    await openCategory(app, 2);
    await fold(app, "TM Ue").click();
    await expect(
      page.getByText("Alle Termine sind ausgeschaltet.", { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("checkbox")).toHaveCount(3);
    await expect(app.button(/^Andere Gruppen/)).toHaveCount(0);
  });

  test("classes without a group have neither groups nor hints", async ({
    app,
    page,
  }) => {
    await open(app, [bme1([1])]);
    await openCategory(app, null);
    await fold(app, "TM SU").click();
    await expect(
      page.getByRole("checkbox", { name: "Mo 08:00 · KA.1" }),
    ).not.toBeChecked();
    await expect(page.getByText(/^Gruppe /)).toHaveCount(0);
    await expect(app.button("Nur diese")).toHaveCount(0);
    await expect(
      page.getByText("Alle Termine sind ausgeschaltet."),
    ).toHaveCount(0);
  });

  test("the same class twice stays two lines", async ({ app, page }) => {
    await open(app, [
      timetable("T", [subject("A", {}), subject("A", {})], { off: [1] }),
    ]);
    await openCategory(app, null);
    await fold(app, "A SU").click();
    await expect(page.getByRole("checkbox")).toHaveCount(2);
    await expect(page.getByRole("checkbox").nth(0)).toBeChecked();
    await expect(page.getByRole("checkbox").nth(1)).not.toBeChecked();
  });

  test("closes for good once the profile open has no such category", async ({
    app,
    page,
  }) => {
    await app.open({
      profiles: [profile("Plan A", [bme1()]), profile("Plan B", [BEI3])],
    });
    await app.openPanel("Gruppen");
    await openCategory(app, 3);
    const change = async (from: string, to: string) => {
      await app.button(`${from}: Profil wechseln und exportieren`).click();
      await app.button(to, app.dialog).click();
      await expect(app.dialog).toHaveCount(0);
    };
    await change("Plan A", "Plan B");
    await expect(page.getByRole("heading", { name: "BEI3" })).toBeVisible();
    await change("Plan B", "Plan A");
    await expect(page.getByRole("heading", { name: "BME1" })).toBeVisible();
  });
});

test.describe("where a timetable comes from", () => {
  test.use({ catalog: CATALOG });

  const origin = (path: string) => ({
    origin: { kind: "catalog", path } as const,
  });
  const held = timetable("BEI3", SUBJECTS, origin("EI/BEI3.timetable"));
  const older = timetable(
    "BEI3",
    SUBJECTS.slice(1),
    origin("EI/BEI3.timetable"),
  );
  const line = (page: Page, text: string) =>
    expect(page.getByText(text, { exact: true })).toBeVisible();

  test("its own, current, outdated, no longer there", async ({ app, page }) => {
    await open(app, [
      { ...BEI3, name: "Eigen" },
      { ...held, name: "Neu" },
      { ...older, name: "Alt" },
      timetable("Weg", SUBJECTS, origin("EI/Weg.timetable")),
    ]);
    await line(page, "Eigener Stundenplan · keine Updates");
    await line(page, "Aus dem Katalog · aktuell");
    await line(page, "Aus dem Katalog · veraltet");
    await line(page, "Nicht mehr im Katalog");
    await expect(app.button(/^Update für/)).toHaveCount(1);
    await app.button("Update für Alt verfügbar").click();
    await expect(
      app.dialog.getByRole("heading", { name: "Update für Alt" }),
    ).toBeVisible();
  });

  test.describe("offline", () => {
    test.use({ expectedErrors: NO_ANSWER });

    test("the catalog is not within reach", async ({ app, page, context }) => {
      await open(app, [older]);
      await line(page, "Aus dem Katalog · veraltet");
      await context.setOffline(true);
      await line(page, "Aus dem Katalog · Katalog nicht erreichbar");
      await expect(app.button(/^Update für/)).toHaveCount(0);
    });
  });

  test.describe("a catalog that fails", () => {
    test.use({ expectedErrors: /interactive-widget|status of 500/ });

    test("as long as the catalog does not answer it says so", async ({
      app,
      page,
      context,
    }) => {
      let answer = () => {};
      const asked = new Promise<void>((resolve) => (answer = resolve));
      await context.route("**/catalog/index.json*", async (route) => {
        await asked;
        await route.fulfill({ status: 500 });
      });
      await open(app, [held]);
      await line(page, "Aus dem Katalog · wird geladen…");
      answer();
      await line(page, "Aus dem Katalog · Katalog nicht erreichbar");
    });
  });

  test("a catalog that is ignored", async ({ app, page }) => {
    await app.open({
      profiles: [profile("Plan A", [older])],
      raw: { "tt.catalogmode.v1": JSON.stringify("ignore") },
    });
    await app.openPanel("Gruppen");
    await line(page, "Aus dem Katalog · Katalog ignoriert");
  });
});

test("a timetable is downloaded as a file, also from a locked profile", async ({
  app,
}) => {
  await app.open({ profiles: [profile("Plan A", [bme1()], true)] });
  await app.openPanel("Gruppen");
  const file = await app.download(app.button("BME1 herunterladen"));
  expect(file.name).toBe("BME1.timetable");
  expect(JSON.parse(file.text)).toEqual(BME1_CLASSES);
  await expect(
    app.toasts.getByText("Stundenplandatei gespeichert."),
  ).toBeVisible();
});

test.describe("a locked profile", () => {
  test("says so in the panel, shows everything and changes nothing", async ({
    app,
    page,
  }) => {
    await app.open({ profiles: [profile("Plan A", [bme1()], true)] });
    await app.openPanel("Gruppen");
    await expect(
      page.getByText(
        "Das Profil ist gesperrt. Gruppen und Termine lassen sich erst nach dem Entsperren ändern.",
      ),
    ).toBeVisible();
    await expect(app.button("2.1")).toBeDisabled();
    await expect(
      app.button("Alle Gruppen in Kategorie 2 wählen"),
    ).toBeDisabled();
    await expect(app.button("Stundenpläne hinzufügen")).toBeDisabled();
    await expect(app.button("Fach hinzufügen")).toHaveCount(0);
    await expect(app.button(/umbenennen oder entfernen$/)).toHaveCount(0);

    await openCategory(app, 2);
    await fold(app, "TM Ue").click();
    await expect(page.getByRole("checkbox").first()).toBeDisabled();
    await expect(app.button("Nur diese")).toHaveCount(0);
    await expect(app.button(/bearbeiten$/)).toHaveCount(0);
    await app.button("Andere Gruppen anzeigen · 1").click();
    await expect(page.getByRole("checkbox")).toHaveCount(3);
  });

  test("is unlocked in the panel or in the header; the button says what it does", async ({
    app,
  }) => {
    await open(app, [bme1()]);
    const lock = app.button("Profil gegen Änderungen sperren");
    const unlock = app.button("Profil für Änderungen entsperren");
    await lock.click();
    await expect(unlock).toBeVisible();
    await expect(unlock).not.toHaveAttribute("aria-pressed");
    expect((await storedProfiles(app))[0].locked).toBe(true);
    await app.button("Entsperren").click();
    await expect(lock).toBeVisible();
    await expect(app.button("Entsperren")).toHaveCount(0);
    await expect(app.button("2.1")).toBeEnabled();
    await lock.click();
    await unlock.click();
    await expect(app.button("2.1")).toBeEnabled();
  });
});

test("a profile without a timetable leads to adding one", async ({
  app,
  page,
}) => {
  await app.open({
    profiles: [profile("Plan A"), profile("Plan B", [], true)],
  });
  await app.openPanel("Gruppen");
  await expect(
    page.getByText(
      "Gruppen erscheinen hier, sobald das Profil einen Stundenplan hat.",
    ),
  ).toBeVisible();
  await expect(app.button("Stundenpläne hinzufügen")).toHaveCount(2);
  await app.button("Stundenpläne hinzufügen").last().click();
  await expect(
    app.dialog.getByRole("heading", { name: "Stundenpläne hinzufügen" }),
  ).toBeVisible();
});

test("a timetable without classes has its name and “Fach hinzufügen”", async ({
  app,
  page,
}) => {
  await open(app, [timetable("Leer", [])]);
  await expect(sectionOf(page, "Leer")).toBeVisible();
  await expect(page.locator("[aria-pressed=mixed]")).toHaveCount(0);
  await app.button("Fach hinzufügen").click();
  await expect(app.dialog.getByRole("heading")).toBeVisible();
});

test("another tab's choice arrives in the open panel", async ({
  app,
  context,
}) => {
  await open(app, [bme1()]);
  const other = app.inTab(await context.newPage());
  await other.page.goto("/");
  await other.openPanel("Gruppen");
  await other.button("2.1").click();
  await state(app.button("2.1"), "false");
  await other.button("Profil gegen Änderungen sperren").click();
  await expect(app.button("2.1")).toBeDisabled();
});

test.describe("in English", () => {
  test.use({ locale: "en-GB" });

  test("it is the dates of a half of the semester that are not known", async ({
    app,
    page,
  }) => {
    const half = subject("A", {
      repeat: weekly("monday", "SH1", "08:00–09:30"),
    });
    await app.open({ profiles: [profile("Plan A", [timetable("T", [half])])] });
    await app.button("Groups").click();
    await expect(
      page.getByText(/SH1\/SH2 classes show in every week/),
    ).toHaveText(/^The dates of .*hal(f|ves).* not known:/);
  });

  test("the panel speaks English", async ({ app, page }) => {
    await app.open({ profiles: [profile("Plan A", [bme1([1, 3, 6])])] });
    await app.button("Groups").click();
    await expect(page.getByRole("heading", { name: "Groups" })).toBeVisible();
    await expect(
      page.getByText("2.1 and 2.2 partly picked", { exact: true }),
    ).toBeVisible();
    await expect(app.button("All classes without a group")).toHaveText(
      "All classes",
    );
    await expect(
      page.getByText(
        "“TM (Ue)” picked in several groups: 2.1, 2.2. One group per subject.",
      ),
    ).toBeVisible();
    await expect(
      page.getByText(
        "Every class of “TM (SU)” and “CAD (Pr)” is switched off.",
      ),
    ).toBeVisible();
    await app.button("Open category 2").click();
    await fold(app, "TM Ue").click();
    await expect(
      page.getByRole("checkbox", { name: "Tue 08:00 · KA.2" }),
    ).toBeChecked();
  });
});

test.describe("with the colours of a contrast theme", () => {
  test.use({
    contextOptions: {
      ...WITHOUT_MOTION.contextOptions,
      forcedColors: "active",
    },
  });

  test("the group that a class's details have led to is marked", async ({
    app,
    page,
  }) => {
    await open(app, [bme1(BME1_CLASSES.map((_, i) => i))]);
    const group = app.button("2.1");
    await expect(group).toBeVisible();
    const { x, y, width, height } = (await group.boundingBox())!;
    const clip = { x: x - 3, y: y - 3, width: width + 6, height: height + 6 };
    const before = await page.screenshot({ clip });
    await app.block("TM Ue · 2.1").first().click();
    await app.button("In der Gruppenwahl zeigen", app.dialog).click();
    await expect(app.dialog).toHaveCount(0);
    await expect
      .poll(async () => (await page.screenshot({ clip })).equals(before), {
        timeout: 1500,
        intervals: [50],
      })
      .toBe(false);
  });
});
