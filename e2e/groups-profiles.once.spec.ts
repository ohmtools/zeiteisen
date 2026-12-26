import type { Page } from "@playwright/test";

import { expect, test, WITHOUT_MOTION, type App } from "./app";
import { BEI3, profile, timetable } from "./data";
import {
  bme1,
  expectActive,
  expectNames,
  expectOn,
  nameField,
  openProfiles,
  storedProfiles,
  undo,
} from "./groups";

test.use(WITHOUT_MOTION);

const A = profile("Plan A", [bme1()]);
const B = profile("Plan B", [BEI3]);
const C = profile("Plan C");

const trigger = (app: App, name: string) =>
  app.button(`${name}: Profil wechseln und exportieren`);

/** Another tab with the app, as soon as it can be used */
const secondTab = async (app: App, page: Promise<Page>) => {
  const other = app.inTab(await page);
  await other.page.goto("/");
  await expect(other.button("Einstellungen")).toBeVisible();
  return other;
};

test("the menu lists the profiles in their order, the open one is marked, a locked one says so", async ({
  app,
}) => {
  await app.open({
    profiles: [C, { ...A, locked: true }, B],
    active: "Plan A",
  });
  await expect(trigger(app, "Plan A")).toHaveText("Plan A");
  await openProfiles(app, "Plan A");
  const rows = app.dialog
    .getByRole("button", { name: /^Plan [ABC]( gesperrt)?$/ })
    .filter({ hasText: /^Plan/ });
  await expect(rows).toHaveText(["Plan C", "Plan A", "Plan B"]);
  await expect(rows.nth(1)).toHaveAccessibleName("Plan A gesperrt");
  await expect(rows.nth(1)).toHaveAttribute("aria-current", "true");
  await expect(rows.nth(0)).not.toHaveAttribute("aria-current");
  await expect(app.button("„Plan A“ umbenennen", app.dialog)).toBeDisabled();
  await expect(app.button("„Plan A“ löschen", app.dialog)).toBeDisabled();
  await expect(app.button("„Plan A“ duplizieren", app.dialog)).toBeEnabled();
  await expect(app.button("„Plan B“ löschen", app.dialog)).toBeEnabled();
});

test("another profile is opened, stored, and there after a reload", async ({
  app,
  page,
}) => {
  await app.open({ profiles: [A, B] });
  await expect(app.block("TM SU")).toBeVisible();
  await openProfiles(app, "Plan A");
  await app.button("Plan B", app.dialog).click();
  await expect(app.dialog).toHaveCount(0);
  await expect(app.block("PHY SU")).toBeVisible();
  await expect(app.block("TM SU")).toHaveCount(0);
  await expectActive(app, "Plan B");
  await page.reload();
  await expect(trigger(app, "Plan B")).toBeVisible();
});

test("a new profile gets a free name proposed and starts empty if nothing is picked", async ({
  app,
}) => {
  await app.open({ profiles: [A, profile("Profil")] });
  await openProfiles(app, "Plan A");
  await app.button("Neues Profil", app.dialog).click();
  await expect(
    app.dialog.getByRole("heading", { name: "Neues Profil" }),
  ).toBeVisible();
  await expect(nameField(app)).toHaveValue("Profil 2");
  await app.button("Anlegen", app.dialog).click();
  await expect(trigger(app, "Profil 2")).toBeVisible();
  await expectNames(app, ["Plan A", "Profil", "Profil 2"]);
  await expect(app.toasts.getByText(/hinzugefügt/)).toHaveCount(0);
});

test("a name that is taken or no file name is refused at the field, an empty one without a word", async ({
  app,
}) => {
  await app.open({ profiles: [A, B] });
  await openProfiles(app, "Plan A");
  await app.button("„Plan A“ umbenennen", app.dialog).click();
  const save = app.button("Speichern", app.dialog);
  await expect(nameField(app)).toHaveValue("Plan A");
  await expect(save).toBeEnabled();
  for (const [typed, message] of [
    ["plan b", "Es gibt schon ein Profil mit diesem Namen."],
    ["Plan.", "Namen dürfen nicht auf einen Punkt enden."],
    ["a/b", /^Namen dürfen .* nicht enthalten: Sie werden zu Dateinamen\.$/],
    ["con", "„con“ ist unter Windows ein reservierter Dateiname."],
    ["x".repeat(246), "Dieser Name ist für einen Dateinamen zu lang."],
  ] as const) {
    await nameField(app).fill(typed);
    await expect(app.dialog.getByText(message)).toBeVisible();
    await expect(nameField(app)).toHaveAttribute("aria-invalid", "true");
    await expect(nameField(app)).toHaveAccessibleDescription(message);
    await expect(save).toBeDisabled();
    await nameField(app).press("Enter");
  }
  await nameField(app).fill("  ");
  await expect(save).toBeDisabled();
  await expect(nameField(app)).not.toHaveAttribute("aria-invalid", "true");
  await nameField(app).fill("plan a");
  await expect(save).toBeEnabled();
  await nameField(app).press("Enter");
  await expectNames(app, ["plan a", "Plan B"]);
  await expect(trigger(app, "plan a")).toBeVisible();
});

test("a profile that is not open is renamed without opening it", async ({
  app,
}) => {
  await app.open({ profiles: [A, B] });
  await openProfiles(app, "Plan A");
  await app.button("„Plan B“ umbenennen", app.dialog).click();
  await expect(
    app.dialog.getByText(
      "Der Name erscheint in der Profilliste, in Namen heruntergeladener Dateien und als Kalendername beim Export.",
    ),
  ).toBeVisible();
  await nameField(app).fill(" Entwurf ");
  await app.button("Speichern", app.dialog).click();
  await expectNames(app, ["Plan A", "Entwurf"]);
  await expect(trigger(app, "Plan A")).toBeVisible();
});

test("a copy of a locked profile is not locked, holds everything and is open", async ({
  app,
}) => {
  await app.open({
    profiles: [{ ...profile("Plan A", [bme1([1, 5])]), locked: true }, B],
  });
  await openProfiles(app, "Plan A");
  await app.button("„Plan A“ duplizieren", app.dialog).click();
  await expect(
    app.dialog.getByRole("heading", { name: "Profil duplizieren" }),
  ).toBeVisible();
  await expect(nameField(app)).toHaveValue("Plan A 2");
  await app.button("Duplizieren", app.dialog).click();
  await expect(trigger(app, "Plan A 2")).toBeVisible();
  await expectNames(app, ["Plan A", "Plan B", "Plan A 2"]);
  const [first, , copy] = await storedProfiles(app);
  expect(copy).toEqual({ ...first, name: "Plan A 2", locked: false });
});

test("a deleted profile comes back with “Rückgängig”, at its place and open again", async ({
  app,
}) => {
  await app.open({ profiles: [A, B, C], active: "Plan B" });
  await openProfiles(app, "Plan B");
  await app.button("„Plan B“ löschen", app.dialog).click();
  await expect(app.toasts.getByText("Profil „Plan B“ gelöscht.")).toBeVisible();
  await expect(trigger(app, "Plan A")).toBeVisible();
  await expectNames(app, ["Plan A", "Plan C"]);
  await undo(app);
  await expect(trigger(app, "Plan B")).toBeVisible();
  await expectNames(app, ["Plan A", "Plan B", "Plan C"]);
  await expectActive(app, "Plan B");
});

test("deleting the last profile starts an empty one, which goes with “Rückgängig”", async ({
  app,
  page,
}) => {
  await app.open({ profiles: [A] });
  await openProfiles(app, "Plan A");
  await app.button("„Plan A“ löschen", app.dialog).click();
  await expectNames(app, ["Profil"]);
  await expect(
    page.getByRole("heading", { name: "Willkommen bei Zeiteisen" }),
  ).toBeVisible();
  await undo(app);
  await expect(trigger(app, "Plan A")).toBeVisible();
  await expectNames(app, ["Plan A"]);
});

test("“Rückgängig” says so when it no longer can", async ({ app }) => {
  await app.open({ profiles: [A, B] });
  await openProfiles(app, "Plan A");
  await app.button("„Plan B“ löschen", app.dialog).click();
  await openProfiles(app, "Plan A");
  await app.button("„Plan A“ umbenennen", app.dialog).click();
  await nameField(app).fill("Plan B");
  await app.button("Speichern", app.dialog).click();
  await undo(app);
  await expect(
    app.toasts.getByText(
      "Lässt sich nicht mehr rückgängig machen: Inzwischen wurde etwas geändert.",
    ),
  ).toBeVisible();
  await expectNames(app, ["Plan B"]);
});

test("a removed timetable comes back with “Rückgängig”, with its choice", async ({
  app,
  page,
}) => {
  await app.open({
    profiles: [profile("Plan A", [timetable("X", []), bme1([1]), BEI3])],
  });
  await app.openPanel("Gruppen");
  await app.button("BME1 umbenennen oder entfernen").click();
  await app.button("Stundenplan entfernen", app.dialog).click();
  await expect(app.toasts.getByText("„BME1“ entfernt.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "BME1" })).toHaveCount(0);
  await undo(app);
  await expect(page.getByRole("heading", { name: "BME1" })).toBeVisible();
  await expectOn(app, [1]);
  const [{ timetables }] = await storedProfiles(app);
  expect(timetables.map((one) => one.name)).toEqual(["X", "BME1", "BEI3"]);
});

test("a timetable's name is checked against the others of its profile", async ({
  app,
  page,
}) => {
  await app.open({ profiles: [profile("Plan A", [bme1(), BEI3]), B] });
  await app.openPanel("Gruppen");
  await app.button("BME1 umbenennen oder entfernen").click();
  await expect(
    app.dialog.getByRole("heading", { name: "Stundenplan verwalten" }),
  ).toBeVisible();
  await expect(nameField(app)).toHaveValue("BME1");
  const save = app.button("Speichern", app.dialog);
  for (const [typed, message] of [
    ["bei3", "Dieses Profil hat schon einen Stundenplan mit diesem Namen."],
    ["", "Der Name darf nicht leer sein."],
    ["BME1.", "Namen dürfen nicht auf einen Punkt enden."],
  ]) {
    await nameField(app).fill(typed);
    await expect(nameField(app)).toHaveAccessibleDescription(message);
    await expect(save).toBeDisabled();
  }
  await nameField(app).fill(" bme1 ");
  await save.click();
  await expect(page.getByRole("heading", { name: "bme1" })).toBeVisible();
  await expect(app.dialog).toHaveCount(0);
});

test("a dialog left does not keep what was typed", async ({ app }) => {
  await app.open({ profiles: [profile("Plan A", [bme1()])] });
  await app.openPanel("Gruppen");
  const manage = app.button("BME1 umbenennen oder entfernen");
  await manage.click();
  await nameField(app).fill("Anders");
  await app.button("Abbrechen", app.dialog).click();
  await expect(app.dialog).toHaveCount(0);
  await manage.click();
  await expect(nameField(app)).toHaveValue("BME1");
});

test.describe("two tabs", () => {
  test("a dialog about a profile another tab renamed, removed or locked closes for good", async ({
    app,
    context,
  }) => {
    await app.open({ profiles: [A, B] });
    const other = await secondTab(app, context.newPage());
    await openProfiles(app, "Plan A");
    await app.button("„Plan A“ umbenennen", app.dialog).click();
    await expect(nameField(app)).toBeVisible();
    await other.button("Profil gegen Änderungen sperren").click();
    await expect(app.dialog).toHaveCount(0);
    await other.button("Profil für Änderungen entsperren").click();
    await expect(app.button("Profil gegen Änderungen sperren")).toBeVisible();
    await expect(app.dialog).toHaveCount(0);

    await openProfiles(app, "Plan A");
    await app.button("„Plan B“ duplizieren", app.dialog).click();
    await expect(nameField(app)).toBeVisible();
    await openProfiles(other, "Plan A");
    await other.button("„Plan B“ löschen", other.dialog).click();
    await expect(app.dialog).toHaveCount(0);
  });

  test("a locked profile can still be duplicated", async ({ app, context }) => {
    await app.open({ profiles: [A] });
    const other = await secondTab(app, context.newPage());
    await openProfiles(app, "Plan A");
    await app.button("„Plan A“ duplizieren", app.dialog).click();
    await other.button("Profil gegen Änderungen sperren").click();
    await expect
      .poll(async () => (await storedProfiles(app))[0].locked)
      .toBe(true);
    await app.button("Duplizieren", app.dialog).click();
    await expect(trigger(app, "Plan A 2")).toBeVisible();
  });

  test("“Stundenplan verwalten” closes when another tab removes, renames or locks it", async ({
    app,
    context,
  }) => {
    await app.open({ profiles: [A] });
    const other = await secondTab(app, context.newPage());
    await app.openPanel("Gruppen");
    await app.button("BME1 umbenennen oder entfernen").click();
    await expect(nameField(app)).toBeVisible();
    await other.button("Profil gegen Änderungen sperren").click();
    await expect(app.dialog).toHaveCount(0);
    await other.button("Profil für Änderungen entsperren").click();
    await app.button("BME1 umbenennen oder entfernen").click();
    await expect(nameField(app)).toBeVisible();
    await other.openPanel("Gruppen");
    await other.button("BME1 umbenennen oder entfernen").click();
    await nameField(other).fill("Neu");
    await nameField(other).press("Enter");
    await expect(app.dialog).toHaveCount(0);
    await expect(app.page.getByRole("heading", { name: "Neu" })).toBeVisible();
  });

  test("the open profile renamed there stays open, deleted there gives way to the first", async ({
    app,
    context,
  }) => {
    await app.open({ profiles: [A, B, C], active: "Plan B" });
    const other = await secondTab(app, context.newPage());
    await openProfiles(other, "Plan B");
    await other.button("„Plan B“ umbenennen", other.dialog).click();
    await nameField(other).fill("Neu");
    await nameField(other).press("Enter");
    await expect(trigger(app, "Neu")).toBeVisible();
    await openProfiles(other, "Neu");
    await other.button("„Neu“ löschen", other.dialog).click();
    await expect(trigger(app, "Plan A")).toBeVisible();
  });

  test("each tab keeps the profile it has open", async ({ app, context }) => {
    await app.open({ profiles: [A, B] });
    const other = await secondTab(app, context.newPage());
    await openProfiles(other, "Plan A");
    await other.button("Plan B", other.dialog).click();
    await expect(other.block("PHY SU")).toBeVisible();
    await other.button("Profil gegen Änderungen sperren").click();
    await openProfiles(app, "Plan A");
    await expect(app.button("„Plan B“ löschen", app.dialog)).toBeDisabled();
    await expect(app.block("TM SU")).toBeAttached();
  });

  test("“Rückgängig” holds and is stored although another tab has written", async ({
    app,
    context,
    page,
  }) => {
    await app.open({ profiles: [A, B] });
    const other = await secondTab(app, context.newPage());
    await other.button("Profil gegen Änderungen sperren").click();
    await other.button("Profil für Änderungen entsperren").click();
    await expect(app.button("Profil gegen Änderungen sperren")).toBeVisible();
    await openProfiles(app, "Plan A");
    await app.button("„Plan B“ löschen", app.dialog).click();
    await expectNames(app, ["Plan A"]);
    await undo(app);
    await expectNames(app, ["Plan A", "Plan B"]);
    await page.reload();
    await openProfiles(app, "Plan A");
    await expect(app.button("Plan B", app.dialog)).toBeVisible();
  });

  test("a name taken there meanwhile is refused, the dialog stays open", async ({
    app,
    context,
  }) => {
    await app.open({ profiles: [A] });
    const other = await secondTab(app, context.newPage());
    await openProfiles(app, "Plan A");
    await app.button("Neues Profil", app.dialog).click();
    await nameField(app).fill("Neu");
    await openProfiles(other, "Plan A");
    await other.button("„Plan A“ duplizieren", other.dialog).click();
    await nameField(other).fill("neu");
    await nameField(other).press("Enter");
    await expect(
      app.dialog.getByText("Es gibt schon ein Profil mit diesem Namen."),
    ).toBeVisible();
    await expect(app.button("Anlegen", app.dialog)).toBeDisabled();
  });
});

test("a browser that refuses to store: everything works on, and it says so once", async ({
  app,
  page,
}) => {
  await app.open({ profiles: [A, B], active: "Plan B" });
  await expect(trigger(app, "Plan B")).toBeEnabled();
  await page.evaluate(() => {
    const { setItem } = Storage.prototype;
    Storage.prototype.setItem = function (key, value) {
      if (key === "tt.profiles.v1") throw new Error("full");
      setItem.call(this, key, value);
    };
  });
  await openProfiles(app, "Plan B");
  await app.button("„Plan B“ duplizieren", app.dialog).click();
  await nameField(app).press("Enter");
  await expect(trigger(app, "Plan B 2")).toBeVisible();
  await expect(app.toasts.getByRole("listitem")).toHaveCount(1);
  await app.button("Profil gegen Änderungen sperren").click();
  await expect(app.button("Profil für Änderungen entsperren")).toBeVisible();
  await expect(app.toasts.getByRole("listitem")).toHaveCount(1);
  await expectActive(app, "Plan B");
  await page.reload();
  await expect(trigger(app, "Plan B")).toBeVisible();
});

test.describe("in English", () => {
  test.use({ locale: "en-GB" });

  test("the profiles speak English", async ({ app, page }) => {
    await app.open({ profiles: [A] });
    await app.button("Plan A: Switch and export profiles").click();
    await app.button("Rename “Plan A”", app.dialog).click();
    await expect(
      app.dialog.getByRole("heading", { name: "Rename" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await app.button("Plan A: Switch and export profiles").click();
    await app.button("New profile", app.dialog).click();
    await expect(nameField(app)).toHaveValue("Profile");
    await app.button("Create", app.dialog).click();
    await app.button("Profile: Switch and export profiles").click();
    await app.button("Delete “Profile”", app.dialog).click();
    await expect(page.getByText("Profile “Profile” deleted.")).toBeVisible();
    await app.button("Undo").click();
    await expect(
      app.button("Profile: Switch and export profiles"),
    ).toBeVisible();
  });
});
