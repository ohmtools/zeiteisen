import { expect, m, test } from "./app";
import { BEI3, profile } from "./data";

test("profiles are created, renamed, switched and deleted, with Undo", async ({ app }) => {
  const name = app.dialog.getByLabel(m.profile_name(), { exact: true });
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await app.showDay("Mo");

  await app.openProfiles("Plan A");
  await app.button(m.profile_add(), app.dialog).click();
  await name.fill("plan a");
  await expect(app.dialog.getByText(m.profile_name_taken())).toBeVisible();
  await expect(app.button(m.profile_create(), app.dialog)).toBeDisabled();
  await name.fill("Entwurf");
  await app.button(m.profile_create(), app.dialog).click();
  await expect(app.grid.getByText(m.empty_title({ name: "Entwurf" }))).toBeVisible();

  await app.openProfiles("Entwurf");
  await app.button(m.profile_rename_named({ name: "Entwurf" }), app.dialog).click();
  await name.fill("Plan B");
  await app.button(m.profile_save(), app.dialog).click();
  await expect(app.grid.getByText(m.empty_title({ name: "Plan B" }))).toBeVisible();

  await app.openProfiles("Plan B");
  await app.button("Plan A", app.dialog).click();
  await expect(app.block("MA3 SU")).toBeVisible();

  await app.openProfiles("Plan A");
  await app.button(m.profile_delete_named({ name: "Plan A" }), app.dialog).click();
  await expect(app.toasts.getByText(m.toast_profile_removed({ name: "Plan A" }))).toBeVisible();
  await expect(app.block("MA3 SU")).toHaveCount(0);
  await app.undo();
  await expect(app.block("MA3 SU")).toBeVisible();
});
