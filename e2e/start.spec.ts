import { expect, m, test } from "./app";
import { CATALOG, SUBJECTS } from "./data";

test("the first visit offers the ways in, an empty timetable opens the groups", async ({
  app,
  page,
}) => {
  await app.open();
  await expect(page.getByRole("heading", { name: m.welcome_title() })).toBeVisible();
  await expect(app.button(m.welcome_catalog())).toBeVisible();
  await expect(app.button(m.welcome_import())).toBeVisible();
  await expect(app.button(m.panel_groups())).toHaveCount(0);

  await app.button(m.welcome_empty()).click();
  await expect(page.getByRole("heading", { name: m.timetable_default_name() })).toBeVisible();
  await expect(app.button(m.tree_add_subject_short())).toBeVisible();

  await page.reload();
  await expect(app.button(m.panel_groups())).toBeVisible();
  await expect(page.getByRole("heading", { name: m.welcome_title() })).toHaveCount(0);
});

test.describe("with a catalog", () => {
  test.use({ catalog: CATALOG });

  test("a timetable from it arrives, with the semester's dates", async ({ app }) => {
    await app.open({ dates: null });
    await app.button(m.welcome_catalog()).click();
    const listed = app.dialog.getByRole("checkbox");
    await expect(listed).toHaveCount(2);
    await app.dialog.getByRole("searchbox").fill("bei3");
    await expect(listed).toHaveCount(1);
    await app.dialog.getByRole("checkbox", { name: "BEI3" }).click();
    await app.button(m.picker_confirm(), app.dialog).click();

    await expect(app.toasts.getByText(m.picker_added({ count: 1 }))).toBeVisible();
    await expect(app.dialog).toHaveCount(0);
    await app.showDay("Do");
    await expect(app.block("PHY Pr · 2.1")).toBeVisible();
    await expect(app.block("PHY Pr · 2.2"), "meets in even weeks").toHaveCount(0);
    await expect(app.grid.getByRole("button", { name: "Rückmeldung" })).toBeVisible();
  });
});

test("a .timetable file is loaded, a broken one refused with the reason", async ({ app }) => {
  const [first] = SUBJECTS;
  const endsBeforeStart = {
    ...first,
    repeat: { ...first.repeat, endTime: { hour: 7, minute: 0 } },
  };
  await app.open();
  await app.button(m.welcome_catalog()).click();
  const upload = app.button(m.picker_upload(), app.dialog);

  await app.upload(
    upload,
    { name: "Kaputt.timetable", text: JSON.stringify([endsBeforeStart]) },
    { name: "Text.timetable", text: "kein JSON" },
  );
  await expect(app.dialog.getByText(`Kaputt.timetable: ${m.upload_error_shape()}`)).toBeVisible();
  await expect(app.dialog.getByText(m.upload_issue_end_time())).toBeVisible();
  await expect(app.dialog.getByText(`Text.timetable: ${m.upload_error_json()}`)).toBeVisible();
  await expect(app.dialog.getByRole("checkbox")).toHaveCount(0);

  await app.upload(upload, { name: "Mein Plan.timetable", text: JSON.stringify(SUBJECTS) });
  await expect(app.dialog.getByRole("checkbox", { name: "Mein Plan" })).toBeChecked();
  await expect(app.dialog.getByText(m.upload_error_shape())).toHaveCount(0);
  await app.button(m.picker_confirm(), app.dialog).click();
  await app.showDay("Mo");
  await expect(app.block("MA3 SU KA.101")).toBeVisible();
});
