import type { Locator, Page } from "@playwright/test";

import { expect, test, WITHOUT_MOTION, type App } from "./app";
import { profile, subject, timetable } from "./data";
import {
  bme1,
  fold,
  nameField,
  openCategory,
  openProfiles,
  panel,
  PICKED,
} from "./groups";

test.use(WITHOUT_MOTION);

const CATEGORIES = [1, 2, 3, 6, 12];
const RULER = timetable(
  "T",
  CATEGORIES.flatMap((n) =>
    Array.from({ length: n }, (_, i) =>
      subject(`F${n}`, { kind: ["Pr"], group: `${n}.${i + 1}` }),
    ),
  ),
);

const boxOf = async (one: Locator) => (await one.boundingBox())!;

const openGroups = async (app: App) => {
  await app.button("Gruppen").click();
  await expect(
    app.page.getByRole("heading", { name: "Gruppen" }),
  ).toBeVisible();
  // It has arrived
  const { width } = app.page.viewportSize()!;
  await expect
    .poll(async () => {
      const box = await boxOf(panel(app));
      return box.x + box.width - width;
    })
    .toBeLessThan(0.5);
};

/** Nothing in there reaches over its right edge */
const expectNothingSticksOut = async (within: Locator) => {
  const out = await within.evaluate((one) => {
    // The header is `display: contents`, it has no box.
    const right = one.getBoundingClientRect().right || innerWidth;
    return [...one.querySelectorAll("button, span, p, h2, h3, input")]
      .filter((part) => part.getBoundingClientRect().right > right + 1)
      .map((part) => part.textContent?.slice(0, 40));
  });
  expect(out).toEqual([]);
};

for (const [width, height] of [
  [360, 740],
  [844, 390],
  [1440, 900],
]) {
  test.describe(`${width} × ${height}`, () => {
    test.use({ viewport: { width, height } });

    test("the cells of all categories stand below each other like a ruler: n equal parts of one width", async ({
      app,
    }) => {
      await app.open({ profiles: [profile("Plan A", [RULER])] });
      await openGroups(app);
      const whole = await boxOf(app.button("1.1"));
      for (const n of CATEGORIES)
        for (const i of [1, Math.ceil(n / 2), n]) {
          const cell = await boxOf(app.button(`${n}.${i}`));
          const at = whole.x + (whole.width * (i - 1)) / n;
          expect(Math.abs(cell.x - at), `${n}.${i}`).toBeLessThan(1);
          expect(Math.abs(cell.width - whole.width / n)).toBeLessThan(1);
          expect(cell.height).toBeCloseTo(30, 0);
        }
      await expect(app.button("12.12")).toHaveText("12");
      const fits = await app
        .button("12.12")
        .evaluate((one) =>
          [one, ...one.children].every(
            (part) => part.scrollWidth <= part.clientWidth + 1,
          ),
        );
      expect(fits).toBe(true);
    });

    test("long names stay inside the panel, the menu and the header", async ({
      app,
      page,
    }) => {
      const long = "Donaudampfschifffahrt".repeat(6);
      await app.open({
        profiles: [
          profile(long, [
            timetable(long, [
              subject(long, { group: "2.1" }),
              subject(long, { group: "2.2" }),
              subject("A", {}),
            ]),
          ]),
        ],
      });
      const header = page.getByRole("banner");
      await expect(app.button("Einstellungen")).toBeInViewport({ ratio: 1 });
      await expectNothingSticksOut(header);
      await openGroups(app);
      await expectNothingSticksOut(panel(app));
      await openCategory(app, 2);
      await fold(app, `${long} SU`).click();
      await expect(app.button("Nur diese")).toHaveCount(2);
      await expectNothingSticksOut(panel(app));
      await app
        .button(/^(Zurück|Schließen)$/, panel(app))
        .first()
        .click();
    });
  });
}

test.describe("compact", () => {
  test.use({ viewport: { width: 834, height: 1194 } });

  test("the panel is a sheet from the right over the grid, which is not dimmed by a cell", async ({
    app,
    page,
  }) => {
    await app.open({ profiles: [profile("Plan A", [bme1()])] });
    await openGroups(app);
    const box = await boxOf(panel(app));
    expect(box.x + box.width).toBeCloseTo(834, 0);
    expect(box.width).toBeLessThan(600);
    await app.button("2.1").hover();
    await expect(
      page.locator("main").getByRole("button", { includeHidden: true }).first(),
    ).toHaveCSS("opacity", "1");
  });
});

test.describe("turned", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  const turn = (page: Page, width: number, height: number) =>
    page.setViewportSize({ width, height });

  test("an open category and its open subject stay", async ({ app, page }) => {
    await app.open({ profiles: [profile("Plan A", [bme1(PICKED)])] });
    await openGroups(app);
    await openCategory(app, 2);
    await page.getByRole("searchbox").fill("tm");
    await fold(app, "TM Ue").click();
    await expect(page.getByRole("checkbox")).toHaveCount(2);
    await turn(page, 844, 390);
    await expect(
      page.getByRole("heading", { name: "Kategorie 2" }),
    ).toBeVisible();
    await expect(page.getByRole("checkbox")).toHaveCount(2);
    await expect(page.getByRole("searchbox")).toHaveValue("tm");
  });

  test("a name being typed stays", async ({ app, page }) => {
    await app.open({ profiles: [profile("Plan A", [bme1()])] });
    await openProfiles(app, "Plan A");
    await app.button("„Plan A“ umbenennen", app.dialog).click();
    await nameField(app).fill("Halb get");
    await turn(page, 844, 390);
    await expect(nameField(app)).toHaveValue("Halb get");
    await turn(page, 390, 844);
    await expect(nameField(app)).toHaveValue("Halb get");
  });

  test("what is picked and uploaded to add stays", async ({ app, page }) => {
    await app.open({
      profiles: [profile("Plan A"), profile("Plan B", [bme1()])],
    });
    await openGroups(app);
    await app.button("Stundenpläne hinzufügen").first().click();
    await app.dialog.getByRole("checkbox", { name: "BME1" }).click();
    await app.button("Leerer Stundenplan", app.dialog).click();
    await turn(page, 844, 390);
    await expect(
      app.dialog.getByRole("checkbox", { checked: true }),
    ).toHaveCount(2);
  });
});

for (const [width, words] of [
  [1024, "Gruppen"],
  [1000, ""],
] as const)
  test(`at ${width}px the button of the groups says "${words}" beside its icon`, async ({
    app,
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await app.open({ profiles: [profile("Plan A", [bme1()])] });
    await expect(app.button("Gruppen")).toHaveText(words, {
      useInnerText: true,
    });
  });
