import { expect, m, test } from "./app";
import { BEI3, CATALOG, profile, SUBJECTS, timetable } from "./data";

const PLAN_A = profile("Plan A", [BEI3]);

test("the weeks can be paged, picked and left for today again", async ({ app, page }) => {
  const week = (label: string, number: number) =>
    app.button(new RegExp(`^${label} ?${m.week_number({ number })}`));
  await app.open({ profiles: [PLAN_A] });
  await expect(week(m.week_this(), 43)).toBeVisible();
  await expect(app.button(m.week_today())).toBeDisabled();
  await expect(app.block("PHY Pr · 2.1")).toBeVisible();
  await expect(app.block("SEM S Sa., 24.10.")).toBeVisible();

  await app.button(m.week_next()).click();
  await expect(week(m.week_following(), 44)).toBeVisible();
  await expect(app.block("PHY Pr · 2.2")).toBeVisible();
  await expect(app.block("PHY Pr · 2.1")).toHaveCount(0);
  await expect(app.block("SEM")).toHaveCount(0);

  await week(m.week_following(), 44).click();
  await app.dialog.getByRole("button", { name: /nächsten Monat/ }).click();
  await app.dialog.getByRole("button", { name: "Dienstag, 3. November" }).click();
  await expect(week(m.week_in({ count: 2 }), 45)).toBeVisible();
  await expect(app.grid.getByRole("button", { name: "Allerheiligen" })).toBeVisible();
  await expect(app.grid.getByText(m.grid_no_lectures(), { exact: true })).toBeVisible();
  await expect(app.block("MA3 SU")).toBeVisible();
  await expect(app.block("MA3 Ue")).toHaveCount(0);

  await app.button(m.week_today()).click();
  await expect(week(m.week_this(), 43)).toBeVisible();
  await expect(app.block("MA3 Ue")).toHaveCount(2);
  await expect(page.locator("[aria-current=date]")).toHaveText("21");
});

test("the general view shows every rhythm, filtered by even and odd weeks", async ({ app }) => {
  await app.open({ profiles: [PLAN_A] });
  await app.tab(m.view_general()).click();
  const odd = app.block("PHY Pr · 2.1").filter({ hasText: m.rhythm_odd() });
  const even = app.block("PHY Pr · 2.2").filter({ hasText: m.rhythm_even() });
  await expect(odd).toBeVisible();
  await expect(even).toBeVisible();
  await expect(app.button(m.week_next())).toHaveCount(0);

  await app.tab(m.filter_even()).click();
  await expect(even).toBeVisible();
  await expect(odd).toHaveCount(0);
  await app.tab(m.filter_odd()).click();
  await expect(odd).toBeVisible();
  await expect(even).toHaveCount(0);
  await expect(app.block("MA3 SU")).toBeVisible();
});

test.describe("in the holidays", () => {
  test.use({ now: "2026-09-02T10:00:00+02:00" });

  test("the general view comes first, an empty week leads to the next classes", async ({ app }) => {
    await app.open({ profiles: [PLAN_A] });
    await expect(app.tab(m.view_general())).toHaveAttribute("aria-selected", "true");
    await app.tab(m.view_week()).click();
    await expect(app.grid.getByText(m.week_empty_title())).toBeVisible();
    await app.button(m.week_empty_jump({ date: "5.10." })).click();
    await expect(app.block("MA3 SU")).toBeVisible();
  });
});

test.describe("with a catalog", () => {
  test.use({ catalog: CATALOG });

  test("a class's details name the subject, its room and its module", async ({ app, page }) => {
    await app.open({ profiles: [PLAN_A] });
    await app.block("MA3 SU").click();
    await expect(app.dialog.getByRole("heading", { name: "Mathematik 3" })).toBeVisible();
    await expect(app.dialog.getByText("Mo 08:00–09:30")).toBeVisible();
    await expect(app.dialog.getByText("Prof. Gauß")).toBeVisible();
    await expect(app.dialog.getByText("KA.101 · Keßlerplatz")).toBeVisible();
    await expect(app.dialog.getByRole("link", { name: m.location_maps() })).toHaveAttribute(
      "href",
      "https://maps.example.org/ka",
    );
    await app.button(m.details_module()).click();
    await expect(app.dialog.getByText("Klausur, 90 Minuten")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(app.dialog).toHaveCount(0);
    await expect(app.block("MA3 SU")).toBeFocused();

    await app.block("PHY SU").press("Enter");
    await expect(app.dialog.getByText(m.details_running())).toBeVisible();
    await expect(app.button(m.details_mention())).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(app.dialog).toHaveCount(0);
    await expect(app.block("PHY SU")).toBeFocused();
  });

  test("an update is offered and taken over, an edit ends the updates", async ({ app, page }) => {
    const [lecture, ...others] = SUBJECTS;
    const moved = { ...lecture, repeat: { ...lecture.repeat, location: "KA.999" } };
    const fromCatalog = { origin: { kind: "catalog", path: "EI/BEI3.timetable" } } as const;
    await app.open({
      profiles: [profile("Plan A", [timetable("BEI3", [moved, ...others], fromCatalog)])],
    });
    await app.openPanel(m.panel_groups());
    await expect(page.getByText(m.tree_status_update())).toBeVisible();
    await app.button(m.tree_update({ name: "BEI3" })).click();
    await expect(
      app.dialog.getByText(m.update_change_location({ from: "KA.999", to: "KA.101" })),
    ).toBeVisible();
    await app.button(m.update_confirm(), app.dialog).click();
    await expect(app.block("MA3 SU KA.101")).toBeVisible();
    await expect(page.getByText(m.tree_status_current())).toBeVisible();

    await app.block("MA3 SU").click();
    await app.button(m.details_edit()).click();
    await page
      .getByRole("alertdialog", { name: m.subject_catalog_edit_title({ timetable: "BEI3" }) })
      .getByRole("button", { name: m.subject_catalog_edit_confirm() })
      .click();
    await app.dialog.getByLabel(m.subject_location(), { exact: true }).fill("KA.222");
    await app.button(m.profile_save(), app.dialog).click();
    await expect(app.block("MA3 SU KA.222")).toBeVisible();
    await expect(page.getByText(m.tree_status_own())).toBeVisible();
  });
});

test("a single class is switched off, and shown in the groups", async ({ app, page }) => {
  const panel = page.getByRole("complementary");
  await app.open({ profiles: [PLAN_A] });
  await app.openPanel(m.panel_groups());
  await app.button(m.tree_pick({ category: 2 })).click();
  await expect(app.button(/^MA3 Ue/, panel)).toBeVisible();
  await page.getByRole("searchbox", { name: m.tree_search_label() }).fill("phy");
  await expect(app.button(/^MA3 Ue/, panel)).toHaveCount(0);
  await app.button(/^PHY Pr/, panel).click();
  await expect(page.getByText(m.tree_subject_multi())).toBeVisible();
  await page.getByRole("checkbox", { name: /^Do 10:00 · ungerade KW · WE.002/ }).click();
  await expect(page.getByText(m.tree_subject_multi())).toHaveCount(0);
  await expect(app.block("PHY Pr · 2.1")).toHaveCount(0);

  await app.block("MA3 Ue · 2.2").click();
  await app.button(m.details_show_group()).click();
  await expect(page.getByRole("heading", { name: "BEI3" })).toBeVisible();
  await expect(app.button("2.1")).toHaveAttribute("aria-pressed", "mixed");
});

test("a locked profile cannot be changed until it is unlocked", async ({ app, page }) => {
  await app.open({ profiles: [PLAN_A] });
  await app.openPanel(m.panel_groups());
  await app.button(m.groups_lock_hint()).click();
  await expect(page.getByText(m.tree_locked_text())).toBeVisible();
  await expect(app.button("2.1")).toBeDisabled();
  await app.block("MA3 SU").click();
  await expect(app.button(m.details_show_group())).toBeVisible();
  await expect(app.button(m.details_edit())).toHaveCount(0);
  await page.keyboard.press("Escape");
  await app.button(m.groups_unlock()).click();
  await expect(app.button("2.1")).toBeEnabled();
});

test("a class linked from the notes is found in the grid, and back", async ({ app }) => {
  const chip = app.button("MA3 Ue Di 27.10.", app.notes);
  await app.open({ profiles: [PLAN_A] });
  await app.button(m.notes_insert_mention()).click();
  const search = app.dialog.getByRole("textbox", { name: m.mention_search_label() });
  await search.fill("ma3 ue 2.2");
  await search.press("Enter");
  await app.notes.press("Escape");
  await chip.click();
  await expect(app.button(new RegExp(m.week_number({ number: 44 })))).toBeVisible();

  await app.block("MA3 Ue · 2.2").click();
  await expect(app.dialog.getByText(m.details_notes())).toBeVisible();
  await app.button(new RegExp(`${m.details_to_note()}$`), app.dialog).click();
  await expect(app.dialog).toHaveCount(0);
  await expect(chip).toBeVisible();
});

test("N opens the notes to write, but types in a field", async ({ app, page }) => {
  await app.open({ profiles: [PLAN_A], notes: "Alt" });
  await app.button(m.panel_close()).click();
  await expect(app.notes).toHaveCount(0);
  await page.keyboard.press("n");
  await expect(app.notes).toBeFocused();
  await page.keyboard.type(" und neu");
  await expect(app.notes).toHaveValue("Alt und neu");
});
