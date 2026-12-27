import type { Page } from "@playwright/test";

import { expect, test, type App } from "./app";
import { BEI3, CATALOG, profile } from "./data";

const TOUCH = { hasTouch: true };
const NARROW = { width: 390, height: 844 };
const SHORT = { width: 844, height: 390 };
const COMPACT = { width: 834, height: 1194 };
const WIDE = { width: 1440, height: 900 };
const PLAN = [profile("Drittes Semester", [BEI3])];
const NOTES = "# Mathe\n- [ ] Blatt 3";

const GERMAN = {
  locale: "de-DE",
  colorScheme: "light",
  say: {
    next: "Nächste Woche",
    general: "Allgemein",
    groups: "Gruppen",
    notes: "Notizen",
    settings: "Einstellungen",
    leave: /^(Zurück|Schließen)$/,
    profile: "Drittes Semester: Profil wechseln und exportieren",
    lock: "Profil gegen Änderungen sperren",
  },
} as const;
const ENGLISH = {
  locale: "en-GB",
  colorScheme: "dark",
  say: {
    next: "Next week",
    general: "General",
    groups: "Groups",
    notes: "Notes",
    settings: "Settings",
    leave: /^(Back|Close)$/,
    profile: "Drittes Semester: Switch and export profiles",
    lock: "Lock the profile against changes",
  },
} as const;

const boxOf = async (app: App, name: string) =>
  (await app.button(name).boundingBox())!;

for (const { viewport, ...device } of [
  { viewport: { width: 360, height: 740 }, ...TOUCH },
  { viewport: { width: 400, height: 860 }, ...TOUCH },
  { viewport: SHORT, ...TOUCH },
  { viewport: COMPACT, ...TOUCH },
  { viewport: WIDE },
])
  for (const { locale, colorScheme, say } of [GERMAN, ENGLISH])
    test.describe(`${viewport.width} × ${viewport.height}, ${locale}, ${colorScheme}`, () => {
      test.use({
        viewport,
        ...device,
        locale,
        colorScheme,
        catalog: CATALOG,
        contextOptions: { reducedMotion: "no-preference" },
      });

      test("the week, both panels and the settings open, and the page never scrolls", async ({
        app,
        page,
      }) => {
        const isWide = viewport === WIDE;
        const expectNoScrolling = async () =>
          expect(
            await page.evaluate(() => {
              const { scrollWidth, scrollHeight } = document.documentElement;
              return { width: scrollWidth, height: scrollHeight };
            }),
          ).toEqual(viewport);
        const leave = async () => {
          if (!isWide) await app.button(say.leave).tap();
        };
        // By key: right after `leave` a press at the same place would count as the second half of a double one.
        const open = async (name: string) => {
          const button = app.button(name);
          if ((await button.getAttribute("aria-pressed")) !== "true")
            await button.press("Enter");
        };
        const inside = { ratio: 1 };

        await app.open({ profiles: PLAN, notes: NOTES });
        await expect(app.block("PHY SU")).toBeInViewport(inside);
        await expect(app.button(say.next)).toBeInViewport(inside);
        for (const name of [
          say.profile,
          say.lock,
          say.groups,
          say.notes,
          say.settings,
        ])
          await expect(app.button(name), name).toBeInViewport(inside);
        await expectNoScrolling();

        await app.press(app.tab(say.general));
        await expect(app.block("PHY SU")).toBeInViewport(inside);
        await expectNoScrolling();

        await open(say.groups);
        await expect(app.button("2.2")).toBeInViewport(inside);
        await expectNoScrolling();
        await leave();

        await open(say.notes);
        await expect(
          page.getByRole("checkbox", { name: "Blatt 3" }),
        ).toBeInViewport(inside);
        await expectNoScrolling();
        await leave();

        await open(say.settings);
        await expect(
          page.getByRole("navigation", { name: say.settings }),
        ).toBeVisible();
        await expectNoScrolling();
      });
    });

test.describe("the header", () => {
  const { say } = GERMAN;
  /** Not the heading, which only screen readers have */
  const showsName = (page: Page) =>
    page
      .getByRole("banner")
      .getByText("Zeiteisen", { exact: true })
      .and(page.locator(":not(h1)"));

  for (const { viewport, height, name } of [
    { viewport: NARROW, height: 57, name: false },
    { viewport: SHORT, height: 49, name: false },
    { viewport: WIDE, height: 57, name: true },
  ])
    test(`is one row at ${viewport.width} × ${viewport.height}, ${name ? "with" : "without"} the app's name`, async ({
      app,
      page,
    }) => {
      await page.setViewportSize(viewport);
      await app.open({ profiles: PLAN });
      await expect(app.button(say.profile)).toBeEnabled();
      const grid = (await app.grid.boundingBox())!;
      expect(grid.y).toBe(height);
      const boxes = [];
      for (const one of [say.profile, say.groups, say.notes, say.settings])
        boxes.push(await boxOf(app, one));
      for (const [i, box] of boxes.entries()) {
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThan(height);
        if (i) expect(box.x).toBeGreaterThan(boxes[i - 1].x);
      }
      await expect(showsName(page)).toBeVisible({ visible: name });
    });

  test("has a second row for the week on a tablet held upright", async ({
    app,
    page,
  }) => {
    await page.setViewportSize(COMPACT);
    await app.open({ profiles: PLAN });
    await expect(app.button(say.profile)).toBeEnabled();
    const profile = await boxOf(app, say.profile);
    const week = await boxOf(app, say.next);
    expect(week.y).toBeGreaterThan(profile.y + profile.height);
    expect((await app.grid.boundingBox())!.y).toBeGreaterThan(
      week.y + week.height,
    );
  });

  for (const [percent, viewport] of [
    [125, { width: 288, height: 592 }],
    [150, { width: 240, height: 493 }],
    [200, { width: 180, height: 370 }],
  ] as const)
    // All sizes there grow with the text: that is the same as a phone of 360 px that shrinks.
    test(`names the profile beside its buttons on a phone with text of ${percent} %`, async ({
      app,
      page,
    }) => {
      await page.setViewportSize(viewport);
      await app.open({ profiles: [profile("Plan A", [BEI3])] });
      const boxes = [];
      for (const name of [
        "Plan A: Profil wechseln und exportieren",
        say.lock,
        say.groups,
        say.notes,
        say.settings,
      ]) {
        await expect(app.button(name)).toBeInViewport({ ratio: 1 });
        boxes.push(await boxOf(app, name));
      }
      for (const [i, box] of boxes.entries())
        if (i)
          expect(box.x).toBeGreaterThanOrEqual(
            boxes[i - 1].x + boxes[i - 1].width,
          );
      expect(
        await page
          .getByText("Plan A", { exact: true })
          .evaluate((name) => name.scrollWidth <= name.clientWidth),
      ).toBe(true);
    });

  test("names the app on a phone as long as there is no profile to name", async ({
    app,
    page,
  }) => {
    await page.setViewportSize(NARROW);
    await app.open();
    await expect(
      page.getByRole("heading", { name: "Willkommen bei Zeiteisen" }),
    ).toBeVisible();
    await expect(showsName(page)).toBeVisible();
  });
});

test.describe("the first visit at 360 × 640", () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test("has its three ways one below the other, all in sight and of one width", async ({
    app,
  }) => {
    await app.open();
    const ways = app.grid.getByRole("button");
    await expect(ways).toHaveCount(3);
    const boxes = [];
    for (const way of await ways.all()) {
      await expect(way).toBeInViewport({ ratio: 1 });
      boxes.push((await way.boundingBox())!);
    }
    expect(new Set(boxes.map(({ x, width }) => `${x} ${width}`)).size).toBe(1);
  });
});

test.describe("a window that changes its size", () => {
  const { say } = GERMAN;

  test("keeps the open panel, beside the week or over it", async ({
    app,
    page,
  }) => {
    await page.setViewportSize(WIDE);
    await app.open({ profiles: PLAN, notes: NOTES });
    await app.press(app.button(say.groups));
    const group = app.button("2.2");
    await expect(group).toBeInViewport({ ratio: 1 });
    await expect(app.block("PHY SU")).toBeInViewport({ ratio: 1 });
    await page.setViewportSize(COMPACT);
    await expect(group).toBeInViewport({ ratio: 1 });
    await page.setViewportSize(NARROW);
    await expect(group).toBeInViewport({ ratio: 1 });
    await page.setViewportSize(WIDE);
    await expect(group).toBeInViewport({ ratio: 1 });
    await expect(app.block("PHY SU")).toBeInViewport({ ratio: 1 });
  });

  test("keeps a question of the settings open and what is chosen in it", async ({
    app,
    page,
  }) => {
    await page.setViewportSize(WIDE);
    await app.open({ profiles: PLAN, notes: NOTES });
    await app.openSettings("Sicherung");
    await app.press(app.button("Daten löschen…"));
    const notes = app.dialog.last().getByRole("checkbox", { name: /^Notizen/ });
    await notes.click();
    await page.setViewportSize(COMPACT);
    await expect(notes).toBeVisible();
    await expect(notes).toBeChecked();
    await page.setViewportSize(WIDE);
    await expect(notes).toBeChecked();
    await page.keyboard.press("Escape");
    await expect(notes).toHaveCount(0);
    await page.setViewportSize(COMPACT);
    await expect(app.button("Daten löschen…")).toBeVisible();
    await expect(notes, "it does not come back by itself").toHaveCount(0);
  });
});

test.describe("in a window at 400 %", () => {
  test.use({ viewport: { width: 320, height: 256 } });

  test("a long name of the profile leaves the last button whole", async ({
    app,
  }) => {
    await app.open({
      profiles: [profile("Mein Stundenplan für das dritte Semester", [BEI3])],
    });
    await expect(app.button("Einstellungen")).toBeInViewport({ ratio: 1 });
  });
});
