import { expect, m, test } from "./app";
import { BEI3, CATALOG, NOTES, profile } from "./data";

const PLAN_A = profile("Plan A", [BEI3]);

test.describe("with a catalog", () => {
  test.use({ catalog: CATALOG });

  test("a share link brings the chosen groups, and opens what is there", async ({
    app,
    page,
    context,
  }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await app.open({ profiles: [PLAN_A] });
    await app.openPanel(m.panel_groups());
    await app.button("2.2").click();
    await app.openProfiles("Plan A");
    await app.button(m.groups_export_link(), app.dialog).click();
    await expect(app.toasts.getByText(m.toast_link_copied())).toBeVisible();
    const link = await page.evaluate(() => navigator.clipboard.readText());

    await app.open({}, link);
    await expect(app.dialog.getByText(m.import_found_catalog({ name: "BEI3" }))).toBeVisible();
    await app.dialog.getByLabel(m.profile_name(), { exact: true }).fill("Von Mia");
    await app.button(m.import_confirm(), app.dialog).click();
    await expect(app.toasts.getByText(m.toast_imported({ name: "Von Mia" }))).toBeVisible();
    await expect(app.block("MA3 Ue · 2.1")).toBeVisible();
    await expect(app.block("MA3 Ue · 2.2")).toHaveCount(0);

    await app.openProfiles("Von Mia");
    await app.button(m.profile_default(), app.dialog).click();
    await expect(app.block("MA3")).toHaveCount(0);
    await page.goto(link);
    await expect(app.toasts.getByText(m.toast_link_known({ name: "Von Mia" }))).toBeVisible();
    await expect(app.dialog).toHaveCount(0);
  });
});

test("a backup is saved and loaded into an empty app", async ({ app, page }) => {
  await app.open({ profiles: [PLAN_A], notes: NOTES });
  await app.openSettings(m.data_section_backup());
  const backup = await app.download(app.button(m.backup_save()));
  expect(backup.name).toBe("zeiteisen-2026-10-21.backup");

  await app.open();
  await app.openSettings(m.data_section_backup());
  const load = app.button(m.backup_load());
  await app.upload(load, { name: "Kaputt.backup", text: '{"v":1}' });
  await expect(app.toasts.getByText(m.backup_error())).toBeVisible();
  await app.upload(load, backup);
  const question = page.getByRole("alertdialog", { name: m.backup_restore_title() });
  await question.getByRole("button", { name: m.backup_restore_confirm() }).click();
  await expect(app.block("MA3 SU")).toBeVisible();
  await expect(app.notes).toContainText("Blatt 3");
});

test("a profile goes out as a file and comes back, and as a calendar", async ({ app }) => {
  await app.open({ profiles: [PLAN_A] });
  await app.openProfiles("Plan A");
  const calendar = await app.download(app.button(".ics", app.dialog));
  expect(calendar.name).toBe("Plan A.ics");
  expect(calendar.text).toContain("SUMMARY:MA3 (Ue) · BEI3");
  await expect(app.toasts.getByText(/Kalendereinträge gespeichert/)).toBeVisible();
  const file = await app.download(app.button(".profile", app.dialog));
  expect(file.name).toBe("Plan A.profile");

  await app.open();
  await app.button(m.welcome_import()).click();
  const choose = app.button(m.import_file(), app.dialog);
  await app.upload(choose, { name: "Kaputt.profile", text: "[{}]" });
  await expect(app.dialog.getByText(m.import_error())).toBeVisible();
  await app.upload(choose, file);
  await expect(app.toasts.getByText(m.toast_imported({ name: "Plan A" }))).toBeVisible();
  await expect(app.block("MA3 SU")).toBeVisible();
});

test("the language is switched and kept, with everything else", async ({ app, page }) => {
  await app.open({ profiles: [PLAN_A], notes: NOTES });
  await app.openSettings(m.settings_general());
  await app.tab("English").click();
  const inEnglish = page.getByRole("tab", { name: m.view_general({}, { locale: "en" }) });
  await expect(inEnglish).toBeVisible();
  await expect(app.block("MA3 SU KA.101 Mon")).toBeVisible();
  await page.reload();
  await expect(inEnglish).toBeVisible();
  await expect(app.block("MA3 SU")).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /Blatt 3/ })).toBeVisible();
});

test("what another tab changes arrives here", async ({ app, page, context }) => {
  await app.open({ profiles: [PLAN_A], notes: NOTES });
  const other = app.inTab(await context.newPage());
  await other.page.goto("/");
  await other.openPanel(m.panel_groups());
  await other.button("2.2").click();
  await expect(app.block("MA3 Ue · 2.2")).toHaveCount(0);
  await expect(app.block("MA3 Ue · 2.1")).toBeVisible();

  await page.getByRole("checkbox", { name: /Blatt 3/ }).click();
  await other.openPanel(m.notes_title());
  await expect(other.page.getByRole("checkbox", { name: /Blatt 3/ })).toBeChecked();
});

test("“Delete data…” starts the app afresh", async ({ app, page }) => {
  await app.open({ profiles: [PLAN_A], notes: NOTES });
  await app.openSettings(m.data_section_backup());
  await app.button(m.data_delete()).click();
  await app.dialog.getByRole("checkbox", { name: m.data_delete_profiles() }).click();
  await app.dialog.getByRole("checkbox", { name: m.data_delete_notes() }).click();
  await app.button(m.data_delete_confirm(), app.dialog).click();
  await expect(page.getByRole("heading", { name: m.welcome_title() })).toBeVisible();
});

test.describe("with the service worker", () => {
  test.use({ serviceWorkers: "allow" });

  test("the app opens offline after the first visit", async ({ app, page, context }) => {
    await app.open({ profiles: [PLAN_A] });
    await page.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    await page.reload();
    await app.openPanel(m.panel_groups());
    await app.button("2.2").click();
    await expect(app.block("MA3 Ue · 2.2")).toHaveCount(0);
  });
});
