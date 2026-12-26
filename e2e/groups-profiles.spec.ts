import { expect, test, WITHOUT_MOTION, type App } from "./app";
import { BEI3, profile } from "./data";
import { bme1, expectNames, nameField, openProfiles, undo } from "./groups";

test.use(WITHOUT_MOTION);

const A = profile("Plan A", [bme1()]);
const B = profile("Plan B", [BEI3]);

const trigger = (app: App, name: string) =>
  app.button(`${name}: Profil wechseln und exportieren`);

const openByKey = async (app: App, name: string) => {
  await expect(trigger(app, name)).toBeEnabled();
  await trigger(app, name).press("Enter");
  await expect(app.button("Neues Profil", app.dialog)).toBeVisible();
};

test("profiles are created, renamed, opened and deleted, with “Rückgängig”", async ({
  app,
}) => {
  await app.open({ profiles: [A] });
  await app.showDay("Mo");
  await openProfiles(app, "Plan A");
  await app.press(app.button("Neues Profil", app.dialog));
  await nameField(app).fill("Entwurf");
  await app.press(app.button("Anlegen", app.dialog));
  await expect(app.grid.getByText(/„Entwurf“/)).toBeVisible();

  await openProfiles(app, "Entwurf");
  await app.press(app.button("„Entwurf“ umbenennen", app.dialog));
  await nameField(app).fill("Plan B");
  await app.press(app.button("Speichern", app.dialog));
  await expect(trigger(app, "Plan B")).toBeVisible();

  await openProfiles(app, "Plan B");
  await app.press(app.button("Plan A", app.dialog));
  await expect(app.block("TM SU")).toBeVisible();
  await openProfiles(app, "Plan A");
  await app.press(app.button("„Plan A“ löschen", app.dialog));
  await expect(app.block("TM SU")).toHaveCount(0);
  await undo(app);
  await expect(app.block("TM SU")).toBeVisible();
  await expectNames(app, ["Plan A", "Plan B"]);
});

test("the menu closes with Esc, the focus goes back to its button", async ({
  app,
  page,
}) => {
  await app.open({ profiles: [A, B] });
  await openByKey(app, "Plan A");
  await page.keyboard.press("Escape");
  await expect(app.dialog).toHaveCount(0);
  await expect(trigger(app, "Plan A")).toBeFocused();
});

test("choosing or deleting a profile gives the focus back to the button", async ({
  app,
}) => {
  await app.open({ profiles: [A, B] });
  await openByKey(app, "Plan A");
  await app.button("Plan B", app.dialog).press("Enter");
  await expect(app.dialog).toHaveCount(0);
  await expect(trigger(app, "Plan B")).toBeFocused();
  await openByKey(app, "Plan B");
  await app.button("„Plan B“ löschen", app.dialog).press("Enter");
  await expect(app.dialog).toHaveCount(0);
  await expect(trigger(app, "Plan A")).toBeFocused();
});

for (const [name, title, value] of [
  ["„Plan B“ umbenennen", "Umbenennen", "Plan B"],
  ["„Plan B“ duplizieren", "Profil duplizieren", "Plan B 2"],
])
  test(`${title}: the name has the focus; Esc and Enter lead back to the menu's button`, async ({
    app,
    page,
  }) => {
    await app.open({ profiles: [A, B] });
    await openByKey(app, "Plan A");
    await app.button(name, app.dialog).press("Enter");
    await expect(
      app.dialog.getByRole("heading", { name: title }),
    ).toBeVisible();
    await expect(nameField(app)).toBeFocused();
    await expect(nameField(app)).toHaveValue(value);
    await page.keyboard.press("Escape");
    await expect(app.dialog).toHaveCount(0);
    await expect(trigger(app, "Plan A")).toBeFocused();
    await expectNames(app, ["Plan A", "Plan B"]);

    await openByKey(app, "Plan A");
    await app.button(name, app.dialog).press("Enter");
    await nameField(app).fill("Neu");
    await page.keyboard.press("Enter");
    await expect(app.dialog).toHaveCount(0);
    await expect(
      app.button(/^(Plan A|Neu): Profil wechseln und exportieren$/),
    ).toBeFocused();
  });

test("many profiles scroll in the menu, what stands below them stays within reach", async ({
  app,
}) => {
  const many = Array.from({ length: 30 }, (_, i) => profile(`Plan ${i + 1}`));
  await app.open({ profiles: many });
  await openProfiles(app, "Plan 1");
  await expect(app.dialog).toBeInViewport({ ratio: 0.99 });
  const last = app.button("Importieren…", app.dialog);
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport({ ratio: 1 });
  await app.button("Plan 30", app.dialog).scrollIntoViewIfNeeded();
  await app.press(app.button("Plan 30", app.dialog));
  await expect(trigger(app, "Plan 30")).toBeVisible();
});
