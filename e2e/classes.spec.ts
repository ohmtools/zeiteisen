import { expect, m, test } from "./app";
import { BEI3, profile } from "./data";

test("a class is added, edited, deleted and brought back", async ({ app }) => {
  const field = (name: string) => app.dialog.getByLabel(name, { exact: true });
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await app.openPanel(m.panel_groups());
  await app.button(m.tree_add_subject_short()).click();

  await app.button(m.subject_add_confirm(), app.dialog).click();
  await expect(app.dialog.getByText(m.subject_error_name())).toBeVisible();
  await expect(field(m.subject_name())).toBeFocused();
  await field(m.subject_name()).fill("LAB");
  await app.button(m.kind_laboratory(), app.dialog).click();
  await app.button(m.kind_lecture(), app.dialog).click();
  await field(m.subject_group_label()).fill("2.1");
  await field(m.subject_start()).fill("12:00");
  await field(m.subject_end()).fill("13:30");
  await field(m.subject_location()).fill("KA.200");
  await app.button(m.subject_add_confirm(), app.dialog).click();
  await expect(app.dialog).toHaveCount(0);

  await app.backToGrid();
  await app.showDay("Mo");
  await expect(app.block("LAB Pr · 2.1 KA.200 Mo, 12:00–13:30")).toBeVisible();

  await app.block("LAB").click();
  await app.button(m.details_edit()).click();
  await expect(app.button(m.profile_save(), app.dialog)).toBeDisabled();
  await field(m.subject_location()).fill("KA.300");
  await app.button(m.profile_save(), app.dialog).click();
  await expect(app.block("LAB Pr · 2.1 KA.300")).toBeVisible();

  await app.block("LAB").click();
  await app.button(m.details_edit()).click();
  await app.button(m.subject_delete(), app.dialog).click();
  await expect(app.toasts.getByText(m.toast_subject_removed({ timetable: "BEI3" }))).toBeVisible();
  await expect(app.block("LAB")).toHaveCount(0);
  await app.undo();
  await expect(app.block("LAB Pr · 2.1 KA.300")).toBeVisible();
});
