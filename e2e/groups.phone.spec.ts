import { expect, test, WITHOUT_MOTION } from "./app";
import { profile } from "./data";
import { bme1, openCategory, openProfiles, panel, state } from "./groups";

test.use(WITHOUT_MOTION);

test.beforeEach(async ({ app }) => {
  await app.open({ profiles: [profile("Plan A", [bme1()])] });
});

test("the browser's back closes the category, then the panel", async ({
  app,
  page,
}) => {
  await app.openPanel("Gruppen");
  await openCategory(app, 2);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Gruppen" })).toBeVisible();
  await expect(app.button("3.1")).toBeVisible();
  await page.goBack();
  await expect(panel(app)).toHaveCount(0);
  await expect(app.button("Gruppen")).toBeVisible();
});

test("the panel is a page, with the lock in its header, in a category, too", async ({
  app,
  page,
}) => {
  await app.openPanel("Gruppen");
  const box = (await panel(app).boundingBox())!;
  expect(box.width).toBe(page.viewportSize()!.width);
  const lock = app.button("Profil gegen Änderungen sperren", panel(app));
  await expect(lock).toBeVisible();
  await openCategory(app, 2);
  await lock.tap();
  await expect(app.button("2.1")).toBeDisabled();
  await app.button("Profil für Änderungen entsperren", panel(app)).tap();
  await expect(app.button("2.1")).toBeEnabled();
});

test("a tap on a cell does not leave the grid dimmed", async ({ app }) => {
  await app.openPanel("Gruppen");
  await app.button("2.1").tap();
  await app.button("2.1").tap();
  await state(app.button("2.1"), "true");
  await app.backToGrid();
  await app.showDay("Do");
  await expect(app.block("WT Pr · 3.1")).toHaveCSS("opacity", "1");
});

test("the profiles come in a drawer at the bottom; a tap beside it closes it", async ({
  app,
  page,
  browserName,
}) => {
  await openProfiles(app, "Plan A");
  const { height, width } = page.viewportSize()!;
  await expect
    .poll(async () => {
      const box = (await app.dialog.boundingBox())!;
      return Math.round(box.y + box.height);
    })
    .toBeGreaterThanOrEqual(height);
  // Playwright's Firefox sends touches without the click that follows them
  if (browserName === "firefox") await page.mouse.click(width / 2, 20);
  else await page.touchscreen.tap(width / 2, 20);
  await expect(app.dialog).toHaveCount(0);
});

test("the drawer has one heading", async ({ app }) => {
  test.fail(!!process.env.OLD, "a hidden and a visible one, read out twice");
  await openProfiles(app, "Plan A");
  await expect(
    app.dialog.getByRole("heading", { name: "Profile" }),
  ).toHaveCount(1);
});

test("adding timetables is a page with “Zurück”; back closes it alone", async ({
  app,
  page,
}) => {
  await app.openPanel("Gruppen");
  await app.button("Stundenpläne hinzufügen").tap();
  await expect(app.button("Zurück", app.dialog)).toBeVisible();
  await expect
    .poll(async () => (await app.dialog.boundingBox())!.height)
    .toBeGreaterThan(page.viewportSize()!.height - 2);
  await page.goBack();
  await expect(app.dialog).toHaveCount(0);
  await expect(panel(app)).toBeVisible();
});
