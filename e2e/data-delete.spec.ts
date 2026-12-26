import { expect, test } from "./app";
import { FULL, popup, storedJson } from "./data-tools";

test("deleting data takes what was chosen, starts anew and reaches a second tab", async ({
  app,
  context,
}) => {
  await app.open(FULL);
  const other = app.inTab(await context.newPage());
  await other.page.goto("/");
  await expect(other.block("PHY SU")).toBeVisible();

  await app.openSettings("Sicherung");
  await app.press(app.button("Daten löschen…"));
  const dialog = popup(app, "Daten löschen");
  const confirm = app.button("Löschen", dialog);
  await expect(confirm).toBeDisabled();
  for (const part of [/^Profile /, /^Notizen /])
    await app.press(dialog.getByRole("checkbox", { name: part }));
  await app.press(confirm);

  await expect(
    app.page.getByRole("heading", { name: "Willkommen bei Zeiteisen" }),
  ).toBeVisible();
  await expect(other.block("PHY SU")).toHaveCount(0);
  await other.page.reload();
  await expect(other.page.getByRole("main")).toBeVisible();
  await expect(other.block("PHY SU")).toHaveCount(0);
  expect((await app.stored("tt.profiles.v1")) ?? "").not.toContain("Plan A");
  expect((await app.stored("tt.notes.v1")) ?? "").not.toContain("Übungsblatt");
  expect(await storedJson(app, "tt.locations.v1")).not.toBeNull();
  expect(await storedJson(app, "tt.catalogmode.v1")).toBe("freeze");
});
