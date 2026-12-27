import type { Locator, Page } from "@playwright/test";

import { expect, test, WITHOUT_MOTION, type App } from "./app";
import { BEI3, DATES, dated, profile, subject, weekly } from "./data";
import {
  CROWDED,
  details,
  expectInWindow,
  expectNoScrolling,
  hour,
  hourHeight,
  LEFT,
  OTHERS,
  plan,
  resting,
  RIGHT,
  swipe,
} from "./grid";
import { weekButton } from "./time";

test.use(WITHOUT_MOTION);

const PLAN_A = [profile("Plan A", [BEI3])];

const PHONE = { width: 390, height: 844 };
const TURNED = { width: 844, height: 390 };
const TABLET = { width: 834, height: 1194 };
const DESKTOP = { width: 1440, height: 900 };

for (const viewport of [
  { width: 320, height: 568 },
  { width: 360, height: 740 },
  PHONE,
  TURNED,
  TABLET,
  DESKTOP,
])
  test.describe(`${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport });

    test("both views fit, the page never scrolls, all of the bar is in reach", async ({
      app,
      page,
    }) => {
      await app.open({ profiles: PLAN_A });
      await expect(app.block("PHY SU")).toBeInViewport({ ratio: 1 });
      for (const name of [
        "Vorherige Woche",
        "Zu heute springen",
        "Nächste Woche",
      ])
        await expectInWindow(app.button(name));
      await expectInWindow(weekButton(app, 43));
      await expectNoScrolling(page);
      await app.tab("Allgemein").click();
      await expect(app.block("PHY SU")).toBeInViewport({ ratio: 1 });
      for (const name of [/^Alle/, /^Gerade/, /^Ungerade/]) {
        await expectInWindow(app.tab(name));
        await expect
          .poll(() =>
            app.tab(name).evaluate((one) => one.scrollWidth - one.clientWidth),
          )
          .toBeLessThanOrEqual(0);
      }
      await expectNoScrolling(page);
    });
  });

for (const viewport of [TURNED, TABLET, DESKTOP])
  test.describe(`the whole week at ${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport });

    test("Monday to Friday and “Sonstige” are six columns of one width", async ({
      app,
    }) => {
      await app.open({
        profiles: plan([
          subject("MON", { repeat: weekly("monday", "A", "08:00–09:30") }),
          subject("FRI", { repeat: weekly("friday", "A", "08:00–09:30") }),
          subject("OTH", { repeat: weekly("other", "A", "08:00–09:30") }),
        ]),
      });
      const [monday, friday, other] = [
        await resting(app.block("MON")),
        await resting(app.block("FRI")),
        await resting(app.block("OTH")),
      ];
      const column = other.x - friday.x;
      expect(friday.x - monday.x).toBeCloseTo(4 * column, -0.5);
      expect(friday.width).toBeCloseTo(monday.width, 0);
      expect(other.y, "not at its hour, but on top").toBeLessThan(monday.y);
    });

    test("both views have the same rows above the hours", async ({ app }) => {
      await app.open({ profiles: PLAN_A });
      const top = (await resting(hour(app, "08:00"))).y;
      await app.tab("Allgemein").click();
      await expect(app.tab("Alle Wochen").or(app.tab("Alle"))).toBeVisible();
      expect((await resting(hour(app, "08:00"))).y).toBe(top);
    });
  });

test.describe("a phone turned sideways", () => {
  test.use({ viewport: TURNED });

  test("has one header row, every other hour and blocks of name and group", async ({
    app,
  }) => {
    await app.open({ profiles: plan([...BEI3.subjects.subjects, ...OTHERS]) });
    const views = await resting(app.tab("Woche"));
    const next = await resting(app.button("Nächste Woche"));
    expect(next.y + next.height / 2).toBeCloseTo(
      views.y + views.height / 2,
      -0.8,
    );
    await expect(hour(app, "08:00")).toHaveCount(1);
    await expect(hour(app, "09:00")).toHaveCount(0);
    await expect(hour(app, "10:00")).toHaveCount(1);
    await expect(app.grid.getByText("KA.101")).toHaveCount(0);
    await expect(app.grid.getByText("WE.103")).toHaveCount(0);
    await expect(app.block("MA3 Ue · 2.1")).toBeVisible();
  });

  test("shows details in a sheet from the right that scrolls", async ({
    app,
  }) => {
    await app.open({ profiles: PLAN_A });
    await app.block("MA3 SU").click();
    const sheet = await resting(details(app));
    expect(sheet.width).toBeCloseTo(380, 0);
    expect(sheet.x + sheet.width).toBeCloseTo(844, 0);
    const last = app.button("In der Gruppenwahl zeigen");
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 1 });
  });

  test("fits the card of an empty week, its button in reach", async ({
    app,
  }) => {
    await app.open({
      profiles: plan([subject("SEM", { repeat: dated(["2026-11-12"]) })]),
    });
    await expectInWindow(app.grid.getByRole("heading"));
    await app.button("Zur Woche ab 9.11.").click();
    await expect(app.block("SEM")).toBeVisible();
  });
});

for (const viewport of [
  { width: 740, height: 360 },
  { width: 667, height: 375 },
  { width: 640, height: 360 },
  { width: 568, height: 320 },
])
  test.describe(`a small phone turned sideways, ${viewport.width} px`, () => {
    test.use({ viewport });

    test("has the week between its arrows in sight, however long the profile's name", async ({
      app,
      page,
    }) => {
      const name = "Wintersemester mit Praktika";
      await app.open({ profiles: [profile(name, [BEI3])] });
      const pressAt = async (one: Locator) => {
        await expect(one).toBeInViewport({ ratio: 1 });
        const { x, y, width, height } = await resting(one);
        await page.mouse.click(x + width / 2, y + height / 2);
      };
      await pressAt(app.button("Nächste Woche"));
      await expect(weekButton(app, 44)).toBeInViewport({ ratio: 1 });
      await pressAt(app.button("Vorherige Woche"));
      await expect(weekButton(app, 43)).toBeInViewport({ ratio: 1 });
      await app.tab("Allgemein").click();
      await pressAt(app.tab("Gerade"));
      await expect(app.tab("Gerade")).toHaveAttribute("aria-selected", "true");
      await app.tab("Woche").click();
      await expect(weekButton(app, 43)).toBeInViewport({ ratio: 1 });
    });

    test("shows the calendar of the weeks from edge to edge", async ({
      app,
      page,
    }) => {
      await app.open({ profiles: PLAN_A });
      await weekButton(app, 43).click();
      const calendar = page.getByRole("dialog", { name: "Woche wählen" });
      await expect(calendar).toBeVisible();
      const { x, width } = await resting(calendar);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + width).toBeLessThanOrEqual(viewport.width);
    });

    test("keeps the tab with the focus in sight", async ({ app }) => {
      await app.open({ profiles: PLAN_A });
      await app.tab("Woche").press("ArrowRight");
      await expect(app.tab("Allgemein")).toBeFocused();
      await resting(app.tab("Allgemein"));
      await expect(app.tab("Allgemein")).toBeInViewport();
    });
  });

test.describe("where the hours do not all fit, today's open", () => {
  test.use({ viewport: TURNED });

  const classAt = (name: string, times: string) =>
    subject(name, { repeat: weekly("wednesday", "A", times) });
  /** A short one makes the hours high: not four of them are in sight. */
  const DAY = plan([
    classAt("FRUEH", "08:00–08:45"),
    classAt("VORMITTAG", "10:00–11:30"),
    classAt("NEBEN", "13:00–16:00"),
    classAt("MITTE", "14:00–15:30"),
  ]);
  const at = (page: Page, time: string) =>
    page.clock.setFixedTime(`2026-10-21T${time}:00+02:00`);
  /** Where 08:00 stands in a grid that is not scrolled */
  const TOP = 102;
  const expectAtTop = async (app: App, one: Locator) =>
    expect((await resting(one)).y - (await resting(app.grid)).y).toBeCloseTo(
      TOP,
      -0.8,
    );
  const line = (app: App) => app.grid.locator(".bg-destructive.h-0\\.5");

  test("not scrolled while the next class is in sight", async ({
    app,
    page,
  }) => {
    await at(page, "09:15");
    await app.open({ profiles: DAY });
    await expectAtTop(app, app.block("FRUEH"));
    await expect(app.block("VORMITTAG")).toBeInViewport({ ratio: 1 });
    await expect(line(app)).toBeInViewport();
  });

  test("at the class that runs, of several the one that began last", async ({
    app,
    page,
  }) => {
    await at(page, "14:30");
    await app.open({ profiles: DAY });
    await expectAtTop(app, app.block("MITTE"));
    await expect(line(app)).toBeInViewport();
  });

  test("at now, if the next class is in sight from there", async ({
    app,
    page,
  }) => {
    await at(page, "12:30");
    await app.open({ profiles: DAY });
    await expectAtTop(app, line(app));
    await expect(app.block("NEBEN")).toBeInViewport({ ratio: 1 });
  });

  test("at the next class, if it is too far from now", async ({
    app,
    page,
  }) => {
    await at(page, "11:30");
    await app.open({ profiles: DAY });
    await expectAtTop(app, app.block("NEBEN"));
  });

  test("at the top once none is left", async ({ app, page }) => {
    await at(page, "16:00");
    await app.open({ profiles: DAY });
    await expectAtTop(app, app.block("FRUEH"));
  });

  test("at the top in “Allgemein”", async ({ app, page }) => {
    await page.clock.setFixedTime("2026-09-16T14:30:00+02:00");
    await app.open({ profiles: DAY });
    await expect(app.tab("Allgemein")).toHaveAttribute("aria-selected", "true");
    await expectAtTop(app, app.block("FRUEH"));
  });

  test("in the first picture, and nothing moves after it", async ({
    app,
    page,
  }) => {
    await at(page, "14:30");
    await page.addInitScript(() => {
      const seen: number[] = [];
      Object.assign(window, { seen });
      const look = () => {
        const block = [...document.querySelectorAll("button")].find((one) =>
          one.textContent?.startsWith("MITTE"),
        );
        if (block) seen.push(block.getBoundingClientRect().top);
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await app.open({ profiles: DAY });
    await expectAtTop(app, app.block("MITTE"));
    const seen = await page.evaluate(
      () => (window as unknown as { seen: number[] }).seen,
    );
    expect(new Set(seen).size).toBe(1);
  });
});

test("where all hours fit, they stand still", async ({ app, page }) => {
  await page.setViewportSize(DESKTOP);
  await page.clock.setFixedTime("2026-10-21T14:30:00+02:00");
  await app.open({ profiles: PLAN_A });
  await expect(hour(app, "08:00")).toBeInViewport({ ratio: 1 });
  await expect(hour(app, "19:00")).toBeInViewport({ ratio: 1 });
});

test.describe("a touch screen with the whole week", () => {
  test.use({ viewport: TABLET, hasTouch: true });

  test("a swipe moves on by a week, in the general view by nothing", async ({
    app,
  }) => {
    await app.open({ profiles: PLAN_A });
    await swipe(app, LEFT);
    await expect(weekButton(app, 44)).toBeVisible();
    await swipe(app, RIGHT, app.block("PHY SU"));
    await expect(weekButton(app, 43)).toBeVisible();
    await expect(details(app)).toHaveCount(0);
    await app.tab("Allgemein").click();
    await swipe(app, LEFT);
    await app.tab("Woche").click();
    await expect(weekButton(app, 43)).toBeVisible();
  });
});

test.describe("a touch screen of a desktop's size", () => {
  test.use({ viewport: DESKTOP, hasTouch: true });

  test("is not swiped", async ({ app }) => {
    await app.open({ profiles: PLAN_A });
    await swipe(app, LEFT);
    await expect(weekButton(app, 43)).toBeVisible();
  });
});

test("open details stay open, whole and the same on a turned screen", async ({
  app,
  page,
}) => {
  await page.setViewportSize(TABLET);
  await app.open({ profiles: PLAN_A });
  await app.block("PHY Pr").click();
  for (const viewport of [
    { width: 1194, height: 834 },
    TURNED,
    DESKTOP,
    TABLET,
  ]) {
    await page.setViewportSize(viewport);
    await expect(details(app)).toHaveCount(1);
    await expect(
      details(app).getByRole("heading", { name: "PHY" }),
    ).toBeVisible();
    await expect(async () => expectInWindow(details(app))).toPass();
  }
  await page.keyboard.press("Escape");
  await expect(details(app)).toHaveCount(0);
});

test("an open calendar stays open on a turned phone", async ({ app, page }) => {
  await page.setViewportSize(PHONE);
  await app.open({ profiles: PLAN_A });
  await weekButton(app, 43).click();
  const calendar = page.getByRole("dialog", { name: "Woche wählen" });
  await app.button(/nächste[nr] Monat/i, calendar).click();
  await expect(calendar.getByText("November 2026")).toBeVisible();
  await page.setViewportSize(TURNED);
  await expect(calendar.getByText("November 2026")).toBeVisible();
  await expectInWindow(calendar);
  await expect(app.button("Diese Woche", calendar)).toBeInViewport({
    ratio: 1,
  });
});

test("an all-day list closed on a larger window does not come back", async ({
  app,
  page,
}) => {
  await page.setViewportSize(TURNED);
  await app.open({ profiles: PLAN_A });
  await app.grid.getByRole("button", { name: /Rückmeldung/ }).click();
  const list = page.getByRole("dialog", { name: /^Ganztägig/ });
  await expect(list).toBeVisible();
  await page.keyboard.press("Escape");
  await page.setViewportSize(DESKTOP);
  await page.setViewportSize(TURNED);
  await expect(app.block("PHY SU")).toBeVisible();
  await expect(list).toHaveCount(0);
});

test.describe("how high the hours are", () => {
  const withShortest = (times: string) =>
    plan([
      subject("KURZ", {
        repeat: weekly("wednesday", "A", times, "WE.001"),
      }),
      subject("LANG", { repeat: weekly("monday", "A", "14:00–15:30") }),
    ]);

  test("they fill the grid where three lines of the shortest class fit", async ({
    app,
    page,
  }) => {
    await page.setViewportSize(TABLET);
    await app.open({ profiles: withShortest("08:00–09:30") });
    await expect(hour(app, "19:00")).toBeInViewport({ ratio: 1 });
    expect(await hourHeight(app)).toBeGreaterThan(80);
  });

  for (const [times, height] of [
    ["08:00–08:45", 80],
    ["08:00–08:30", 120],
    ["08:00–09:00", 60],
  ] as const)
    test(`${times} keeps its three lines, the grid scrolls for it`, async ({
      app,
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 640 });
      await app.open({ profiles: withShortest(times) });
      await app.showDay("Mi");
      expect(await hourHeight(app)).toBeCloseTo(height, 0);
      await expect(app.grid.getByText("WE.001")).toBeInViewport({ ratio: 1 });
      await expect(hour(app, "19:00")).not.toBeInViewport();
    });

  test("a phone turned sideways keeps two lines", async ({ app, page }) => {
    await page.setViewportSize(TURNED);
    await app.open({ profiles: withShortest("08:00–08:45") });
    expect(await hourHeight(app)).toBeCloseTo((44 * 60) / 45, 0);
  });

  test("a short class on a single date counts in its own week alone", async ({
    app,
    page,
  }) => {
    await page.setViewportSize(PHONE);
    await app.open({
      profiles: plan([
        subject("LANG", { repeat: weekly("wednesday", "A", "14:00–15:30") }),
        subject("KURZ", { repeat: dated(["2026-10-28"], "08:00–08:30") }),
      ]),
    });
    const before = await hourHeight(app);
    expect(before).toBeLessThan(60);
    await app.button("Nächste Woche").click();
    await expect(app.block("KURZ")).toBeVisible();
    expect(await hourHeight(app)).toBeCloseTo(120, 0);
    await app.button("Nächste Woche").click();
    await expect(weekButton(app, 45)).toBeVisible();
    expect(await hourHeight(app)).toBeCloseTo(before, 0);
  });
});

test.describe("what a narrow block says", () => {
  test.use({ viewport: TABLET });

  const beside = (name: string, type: string, location = "") => [
    subject(name, {
      kind: ["SU", "Ue", "Pr"],
      group: "12.10",
      repeat: weekly("wednesday", type, "10:00–11:30", location),
    }),
    subject("NEBEN", { repeat: weekly("wednesday", "A", "10:00–11:30") }),
  ];

  const isWhole = async (app: App, block: string, text: string) => {
    const outer = await resting(app.block(block));
    const inner = await resting(
      app
        .block(block)
        .getByText(text, { exact: true })
        .filter({ visible: true }),
    );
    expect(inner.x).toBeGreaterThanOrEqual(outer.x - 1);
    expect(inner.x + inner.width).toBeLessThanOrEqual(
      outer.x + outer.width + 1,
    );
    expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height);
  };

  test("the group whole, where the kinds give way", async ({ app }) => {
    await app.open({ profiles: plan(beside("MA3", "A")) });
    await isWhole(app, "MA3", "· 12.10");
  });

  test("the rhythm in one word", async ({ app }) => {
    await app.open({ profiles: plan(beside("MA3", "U", "KA.101")) });
    await app.tab("Allgemein").click();
    await isWhole(app, "MA3", "unger.");
    await isWhole(app, "MA3", "KA.101");
    await expect(app.block("MA3")).toHaveAccessibleName(/ungerade KW/);
  });

  test("that dates are unclear in one word", async ({ app }) => {
    await app.open({ profiles: plan(beside("MA3", "SH1")) });
    await isWhole(app, "MA3", "unklar");
    await expect(app.block("MA3")).toHaveAccessibleName(/Zeitraum unklar/);
  });

  test("a long name wraps between words and covers no neighbour", async ({
    app,
  }) => {
    await app.open({
      profiles: plan([
        subject("Regelungstechnik und Mess Technik", {
          repeat: weekly("wednesday", "A", "10:00–11:30"),
        }),
        subject("NEBEN", { repeat: weekly("wednesday", "A", "10:00–11:30") }),
      ]),
    });
    const block = await resting(app.block("Regelungstechnik"));
    const name = app
      .block("Regelungstechnik")
      .getByText("Regelungstechnik und Mess Technik", { exact: true });
    const text = await resting(name.last());
    expect(text.height, "more than one line").toBeGreaterThanOrEqual(32);
    expect(text.x).toBeGreaterThanOrEqual(block.x);
    expect(text.x + text.width).toBeLessThanOrEqual(block.x + block.width + 1);
  });

  test("three classes at once: two lanes of 48px or more, the last collects", async ({
    app,
    page,
  }) => {
    await app.open({ profiles: plan(CROWDED) });
    const first = await resting(app.block("DIG"));
    const collected = await resting(app.block("Mehrere"));
    expect(collected.x).toBeCloseTo(first.x + first.width + 2, 0);
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(app.block("Mehrere")).toHaveCount(0);
    await expect(app.block("ELT SU")).toBeVisible();
    await expect(app.block("PHY")).toBeVisible();
  });
});

test("the mark of the notes lies beside the name, never over it", async ({
  app,
  page,
}) => {
  await page.setViewportSize(TABLET);
  await app.open({
    profiles: plan([
      subject("Mathematik", {
        repeat: weekly("wednesday", "A", "10:00–11:30"),
      }),
      subject("NEBEN", { repeat: weekly("wednesday", "A", "10:00–11:30") }),
    ]),
    notes: "@[Mathematik SU]",
  });
  const mark = await resting(app.block("Mathematik").locator("svg"));
  const right = await app.block("Mathematik").evaluate((block) => {
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      if (!walker.currentNode.textContent!.startsWith("Mathematik")) continue;
      let box = walker.currentNode.parentElement!;
      while (getComputedStyle(box).overflowX === "visible")
        box = box.parentElement!;
      return box.getBoundingClientRect().right;
    }
    return Infinity;
  });
  expect(right).toBeLessThanOrEqual(mark.x + 4);
});

test("an all-day event over several days is one bar over their columns", async ({
  app,
  page,
}) => {
  await page.setViewportSize(TABLET);
  await app.open({ profiles: PLAN_A, dates: DATES });
  const bar = await resting(
    app.grid.getByRole("button", { name: /Rückmeldung/ }),
  );
  const thursday = await resting(app.block("PHY Pr"));
  expect(bar.x).toBeCloseTo(thursday.x, -0.5);
  expect(bar.width).toBeGreaterThan(2 * thursday.width);
  expect(bar.height).toBe(28);
});
