import { expect, test, WITHOUT_MOTION } from "./app";
import { BEI3, profile, timetable } from "./data";
import {
  bme1,
  expectFocusIn,
  expectOn,
  fold,
  nameField,
  openCategory,
  panel,
  PICKED,
  state,
  storedProfiles,
} from "./groups";

test.use(WITHOUT_MOTION);

test("cells, the switch and the checkboxes work with keys", async ({
  app,
  page,
}) => {
  await app.open({ profiles: [profile("Plan A", [bme1()])] });
  await app.openPanel("Gruppen");
  await app.button("2.1").focus();
  await page.keyboard.press("Tab");
  await expect(app.button("2.2")).toBeFocused();
  await page.keyboard.press("Space");
  await state(app.button("2.2"), "true");
  await page.keyboard.press("Enter");
  await state(app.button("2.2"), "false");
  await expect(app.button("2.2")).toBeFocused();
  await app.button("Alle Gruppen in Kategorie 2 wählen").press("Enter");
  await expect(
    app.button("Alle Gruppen in Kategorie 2 abwählen"),
  ).toBeFocused();

  await app.button("Kategorie 3 öffnen").press("Enter");
  await fold(app, "WT Pr").press("Enter");
  await expect(fold(app, "WT Pr")).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("checkbox").press("Space");
  await expectOn(app, [0, 1, 2, 3, 4, 5]);
});

test("a cell that is disabled is left out by Tab", async ({ app, page }) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await app.openPanel("Gruppen");
  await app.button("Termine ohne Gruppe öffnen").focus();
  await page.keyboard.press("Tab");
  await expect(app.button("Alle Termine ohne Gruppe")).toBeFocused();
});

test("a category takes the focus into its view and gives it back to its button", async ({
  app,
}) => {
  await app.open({ profiles: [profile("Plan A", [bme1()])] });
  await app.openPanel("Gruppen");
  await app.button("Kategorie 2 öffnen").press("Enter");
  await expect(fold(app, "TM Ue")).toBeVisible();
  await expectFocusIn(panel(app));
  await app.button("Zurück").press("Enter");
  await expect(app.button("Kategorie 2 öffnen")).toBeFocused();
});

test("closed with the keyboard, the panel gives the focus to its button, also after the notes", async ({
  app,
}) => {
  await app.open({ profiles: [profile("Plan A", [bme1()])] });
  await app.openPanel("Notizen");
  await app.backToGrid();
  await app.button("Gruppen").press("Enter");
  await expect(panel(app)).toBeVisible();
  await app.button("2.1").press("Enter");
  await app
    .button(app.phone ? "Zurück" : "Schließen", panel(app))
    .press("Enter");
  await expect(panel(app)).toHaveCount(0);
  await expect(app.button("Gruppen")).toBeFocused();
});

test("“Entsperren” goes with the press, the focus stays in the panel", async ({
  app,
}) => {
  await app.open({ profiles: [profile("Plan A", [bme1()], true)] });
  await app.openPanel("Gruppen");
  await app.button("Entsperren").press("Enter");
  await expect(app.button("Entsperren")).toHaveCount(0);
  await expectFocusIn(panel(app));
});

test.describe("renaming and removing a timetable", () => {
  test.beforeEach(async ({ app }) => {
    await app.open({ profiles: [profile("Plan A", [bme1(), BEI3])] });
    // What was open before must not get the focus
    const profiles = app.button("Plan A: Profil wechseln und exportieren");
    await expect(profiles).toBeEnabled();
    await profiles.press("Enter");
    await expect(app.dialog).toBeVisible();
    await app.page.keyboard.press("Escape");
    await expect(app.dialog).toHaveCount(0);
    await app.openPanel("Gruppen");
    await app.button("BME1 umbenennen oder entfernen").press("Enter");
    await expect(nameField(app)).toBeFocused();
  });

  test("Cancel and Esc lead back to its button", async ({ app, page }) => {
    await app.button("Abbrechen", app.dialog).press("Enter");
    await expect(app.button("BME1 umbenennen oder entfernen")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(nameField(app)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(app.dialog).toHaveCount(0);
    await expect(app.button("BME1 umbenennen oder entfernen")).toBeFocused();
  });

  test("Enter saves, the button under the new name has the focus", async ({
    app,
    page,
  }) => {
    await nameField(app).fill("Neu");
    await page.keyboard.press("Enter");
    await expect(app.dialog).toHaveCount(0);
    await expect(app.button("Neu umbenennen oder entfernen")).toBeFocused();
  });

  test("removed: the focus stays in the panel", async ({ app }) => {
    await app.button("Stundenplan entfernen", app.dialog).press("Enter");
    await expect(app.dialog).toHaveCount(0);
    await expect(app.page.getByRole("heading", { name: "BME1" })).toHaveCount(
      0,
    );
    await expectFocusIn(panel(app));
  });
});

test.describe("adding timetables", () => {
  const add = "Stundenpläne hinzufügen";

  test("Cancel leads back to the button", async ({ app }) => {
    await app.open({ profiles: [profile("Plan A", [BEI3])] });
    await app.openPanel("Gruppen");
    await app.button(add).press("Enter");
    await app.button("Abbrechen", app.dialog).press("Enter");
    await expect(app.dialog).toHaveCount(0);
    await expect(app.button(add)).toBeFocused();
  });

  test("the first one, from the empty panel: its button goes, the focus stays in the panel", async ({
    app,
  }) => {
    await app.open({
      profiles: [profile("Plan A"), profile("Plan B", [BEI3])],
    });
    await app.openPanel("Gruppen");
    const inPanel = app.button(add).last();
    await inPanel.press("Enter");
    await app.button("Abbrechen", app.dialog).press("Enter");
    await expect(app.dialog).toHaveCount(0);
    await expect(inPanel).toBeFocused();
    await inPanel.press("Enter");
    await app.dialog.getByRole("checkbox", { name: "BEI3" }).press("Space");
    await app.button("Hinzufügen", app.dialog).press("Enter");
    await expect(app.dialog).toHaveCount(0);
    await expect(app.page.getByRole("heading", { name: "BEI3" })).toBeVisible();
    await expectFocusIn(panel(app));
  });
});

test.describe("in the view of a category", () => {
  test.beforeEach(async ({ app }) => {
    await app.open({ profiles: [profile("Plan A", [bme1()])] });
    await app.openPanel("Gruppen");
  });

  test("the last class of a group switched off: its line goes, “Andere Gruppen” has the focus", async ({
    app,
    page,
  }) => {
    await openCategory(app, 2);
    await app.button("2.2").press("Enter");
    await fold(app, "CAD Pr").press("Enter");
    await expect(page.getByRole("checkbox")).toHaveCount(2);
    await page.getByRole("checkbox").first().press("Space");
    await expect(page.getByRole("checkbox")).toHaveCount(1);
    await expect(app.button("Andere Gruppen anzeigen · 1")).toBeFocused();
  });

  test("the editor closed without a change: the pen of the class", async ({
    app,
    page,
  }) => {
    await openCategory(app, 2);
    await fold(app, "TM Ue").press("Enter");
    const pen = app.button("TM Fr 08:00 · KA.3 bearbeiten");
    await pen.press("Enter");
    await expect(app.button("Speichern", app.dialog)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(app.dialog).toHaveCount(0);
    await expect(pen).toBeFocused();
  });

  test("the class was removed: the row of its subject", async ({ app }) => {
    await openCategory(app, 2);
    await fold(app, "TM Ue").press("Enter");
    await app.button("TM Fr 08:00 · KA.3 bearbeiten").press("Enter");
    await app.button("Termin löschen", app.dialog).press("Enter");
    await expect(app.dialog).toHaveCount(0);
    await expect(fold(app, "TM Ue")).toBeFocused();
  });

  test("the last class of the category was removed: the panel", async ({
    app,
    page,
  }) => {
    await openCategory(app, null);
    await fold(app, "TM SU").press("Enter");
    await app.button("TM Mo 08:00 · KA.1 bearbeiten").press("Enter");
    await app.button("Termin löschen", app.dialog).press("Enter");
    await expect(app.dialog).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "BME1" })).toBeVisible();
    await expectFocusIn(panel(app));
  });
});

test("a choice by a press does not scroll the panel", async ({ app, page }) => {
  await app.open({
    profiles: [
      profile("Plan A", [
        bme1(),
        ...["T1", "T2", "T3", "T4"].map((name) => bme1(PICKED, { name })),
      ]),
    ],
  });
  await app.openPanel("Gruppen");
  const cell = app.button("3.2").last();
  await cell.scrollIntoViewIfNeeded();
  const before = (await cell.boundingBox())!;
  await app.press(cell);
  await state(cell, "true");
  await expect(page.getByText(/WT \(Pr\).*Pro Fach gilt/)).toBeVisible();
  const after = (await cell.boundingBox())!;
  expect(Math.abs(after.y - before.y)).toBeLessThan(2);
});

test("Esc closes the popup, the panel stays", async ({ app, page }) => {
  await app.open({
    profiles: [profile("Plan A", [bme1(), timetable("X", [])])],
  });
  await app.openPanel("Gruppen");
  await app.button("X umbenennen oder entfernen").press("Enter");
  await expect(nameField(app)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(app.dialog).toHaveCount(0);
  await expect(panel(app)).toBeVisible();
  expect((await storedProfiles(app))[0].timetables).toHaveLength(2);
});

test("what takes the welcome away takes the focus over", async ({
  app,
  page,
}) => {
  const isOnPage = () =>
    page.evaluate(() => document.activeElement === document.body);
  await app.open();
  await app.button("Leeren Stundenplan anlegen").press("Enter");
  await expect(page.getByRole("heading", { name: "Gruppen" })).toBeVisible();
  await expect.soft.poll(isOnPage).toBe(false);

  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await app.openPanel("Gruppen");
  await app.button("BEI3 umbenennen oder entfernen").press("Enter");
  await app.button("Stundenplan entfernen", app.dialog).press("Enter");
  await expect(app.button("Leeren Stundenplan anlegen")).toBeVisible();
  await app.button("Rückgängig", app.toasts).press("Enter");
  await expect(app.button("Leeren Stundenplan anlegen")).toHaveCount(0);
  await expect.poll(isOnPage).toBe(false);
});
