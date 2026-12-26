import { expect, test, WITHOUT_MOTION } from "./app";
import { BEI3, profile, timetable } from "./data";
import { bme1, BME1_CLASSES, expectOn, panel, state } from "./groups";

test.use(WITHOUT_MOTION);

test("the grid follows the chosen groups", async ({ app }) => {
  await app.open({ profiles: [profile("Plan A", [bme1()])] });
  await app.showDay("Di");
  await expect(app.block("TM Ue · 2.1 KA.2")).toBeVisible();
  await app.openPanel("Gruppen");
  await app.press(app.button("2.2"));
  await state(app.button("2.2"), "true");
  await app.press(app.button("2.1"));
  await state(app.button("2.1"), "false");
  await expectOn(app, [0, 3, 5, 6]);
  await app.backToGrid();
  await expect(app.block("TM Ue · 2.2")).toBeVisible();
  await expect(app.block("TM Ue · 2.1")).toHaveCount(0);
});

test("“Zurück” leaves a category for the overview, where the panel was", async ({
  app,
  page,
}) => {
  await app.open({
    profiles: [
      profile("Plan A", [
        bme1(),
        ...["T1", "T2", "T3"].map((name) => bme1([0], { name })),
      ]),
    ],
  });
  await app.openPanel("Gruppen");
  await app.press(app.button("Kategorie 3 öffnen").last());
  await expect(
    page.getByRole("heading", { name: "Kategorie 3" }),
  ).toBeVisible();
  await expect(page.getByText("T3", { exact: true })).toBeVisible();
  await app.press(app.button("Zurück"));
  await expect(page.getByRole("heading", { name: "Gruppen" })).toBeVisible();
  await expect(app.button("Kategorie 3 öffnen").last()).toBeInViewport({
    ratio: 1,
  });
});

test("a class's details lead to its group, which comes into sight", async ({
  app,
}) => {
  await app.open({
    profiles: [
      profile("Plan A", [
        timetable("A", BME1_CLASSES),
        timetable("B", BME1_CLASSES),
        BEI3,
      ]),
    ],
  });
  await app.showDay("Do");
  await app.press(app.block("PHY Pr · 2.1"));
  await app.press(app.button("In der Gruppenwahl zeigen", app.dialog));
  await expect(panel(app)).toBeVisible();
  // BEI3 stands behind A and B
  await expect(app.button("2.1").last()).toBeInViewport({ ratio: 1 });
});

test("the panel scrolls, the page does not, however long the choice is", async ({
  app,
  page,
}) => {
  await app.open({
    profiles: [
      profile(
        "Plan A",
        Array.from({ length: 6 }, (_, i) => bme1([0, 3], { name: `T${i}` })),
      ),
    ],
  });
  await app.openPanel("Gruppen");
  await app.button("Fach hinzufügen").last().scrollIntoViewIfNeeded();
  await expect(app.button("Fach hinzufügen").last()).toBeInViewport();
  await expect(page.getByRole("heading", { name: "Gruppen" })).toBeInViewport({
    ratio: 1,
  });
  expect(
    await page.evaluate(() => [
      document.documentElement.scrollHeight - innerHeight,
      scrollY,
    ]),
  ).toEqual([0, 0]);
});
