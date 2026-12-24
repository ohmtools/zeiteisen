import { expect, m, test } from "./app";
import { BEI3, profile } from "./data";

test.use({ contextOptions: { reducedMotion: "no-preference" } });

test.beforeEach(({ app }) => app.open({ profiles: [profile("Plan A", [BEI3])] }));

const LEFT = -1;
const RIGHT = 1;

test("one day at a time: the day bar and a swipe move on, into the next week, too", async ({
  app,
  page,
}) => {
  const shownDay = page
    .getByRole("tablist", { name: m.grid_day_pick() })
    .getByRole("tab", { selected: true });
  await expect(shownDay).toHaveText("Mi21");
  await expect(app.block("PHY SU")).toBeVisible();
  await expect(app.block("MA3")).toHaveCount(0);

  await app.showDay("Di");
  await expect(app.block("MA3 Ue")).toHaveCount(2);
  await app.swipe(RIGHT);
  await expect(shownDay).toHaveText("Mo19");
  await expect(app.block("MA3 SU")).toBeVisible();

  await app.showDay(m.grid_other_short());
  await expect(app.block("SEM")).toBeVisible();
  await app.swipe(LEFT);
  await expect(shownDay).toHaveText("Mo26");
  await expect(app.button(new RegExp(m.week_number({ number: 44 })))).toBeVisible();
});

test("the panels are pages, “Back” leaves them and not the app", async ({ app, page }) => {
  await app.openPanel(m.panel_groups());
  await expect(app.button("2.1")).toBeInViewport({ ratio: 1 });
  await app.button(m.tree_pick({ category: 2 })).tap();
  await expect(page.getByRole("heading", { name: m.tree_category({ category: 2 }) })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: m.tree_category({ category: 2 }) })).toBeHidden();
  await expect(app.button("2.1")).toBeVisible();
  await page.goBack();
  await expect(app.button("2.1")).toBeHidden();

  await app.openPanel(m.notes_title());
  await expect(app.notes).toBeVisible();
  await page.goBack();
  await expect(app.notes).toBeHidden();
  await expect(app.block("PHY SU")).toBeVisible();
});

test("a class's details come in a drawer and lead to the groups", async ({ app, page }) => {
  await app.block("PHY SU").tap();
  await expect(app.dialog.getByRole("heading", { name: "PHY" })).toBeVisible();
  await page.touchscreen.tap(195, 20);
  await expect(app.dialog).toHaveCount(0);
  await app.block("PHY SU").tap();
  await app.button(m.details_show_group(), app.dialog).tap();
  await expect(app.button(m.tree_all_ungrouped())).toBeInViewport({ ratio: 1 });
});
