import { expect, test, WITHOUT_MOTION } from "./app";
import { BEI3, dated, profile, subject, weekly } from "./data";
import {
  dayBar,
  details,
  drag,
  expectInWindow,
  expectNoScrolling,
  hour,
  LEFT,
  OTHERS,
  plan,
  resting,
  RIGHT,
  shownDay,
  swipe,
} from "./grid";
import { weekButton } from "./time";

test.use(WITHOUT_MOTION);

const PLAN_A = [profile("Plan A", [BEI3])];

test("the first picture: today's classes, the hours, the week, the days and both views", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  await expect(app.block("PHY SU")).toBeInViewport({ ratio: 1 });
  await expect(app.block("MA3")).toHaveCount(0);
  for (const text of ["08:00", "12:00", "19:00"])
    await expect(hour(app, text)).toBeInViewport({ ratio: 1 });
  await expect(app.grid.getByText("Keine ganztägigen Termine")).toBeVisible();
  await expect(app.tab("Woche")).toHaveAttribute("aria-selected", "true");
  await expect(app.button(/^Diese Woche ?KW 43/)).toBeInViewport({ ratio: 1 });
  await expect(shownDay(page)).toHaveText(/^Mi ?21$/);
  await expect(dayBar(page).getByRole("tab")).toHaveText([
    /^Mo ?19$/,
    /^Di ?20$/,
    /^Mi ?21$/,
    /^Do ?22$/,
    /^Fr ?23$/,
    "Sonst.",
  ]);
  await expectNoScrolling(page);
});

test("the button of the week has room for the dates of the longest one", async ({
  app,
  page,
}) => {
  await page.clock.setFixedTime("2026-12-16T10:00:00+01:00");
  await app.open({ profiles: PLAN_A });
  await app.button("Nächste Woche").tap();
  await expect(
    app
      .button(/^Nächste Woche ?KW 52/)
      .getByText("21.12.–27.12.")
      .first(),
  ).toBeInViewport({ ratio: 0.9 });
});

test("the general view has the filter in the week's place and days without dates", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  const bar = await resting(shownDay(page));
  await app.tab("Allgemein").tap();
  await expect(shownDay(page)).toHaveText("Mi");
  await expect(app.button("Nächste Woche")).toHaveCount(0);
  await expectInWindow(app.tab("Ungerade KW"));
  expect(await resting(shownDay(page)), "the bar keeps its place").toEqual(bar);
});

test("a swipe moves on by a day, over “Sonstige” into the next week", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  await swipe(app, RIGHT);
  await expect(shownDay(page)).toHaveText(/^Di/);
  await swipe(app, LEFT);
  await swipe(app, LEFT);
  await swipe(app, LEFT);
  await expect(shownDay(page)).toHaveText(/^Fr/);
  await swipe(app, LEFT);
  await expect(shownDay(page)).toHaveText("Sonst.");
  await expect(app.block("SEM")).toBeVisible();
  await swipe(app, LEFT, app.block("SEM"));
  await expect(shownDay(page)).toHaveText(/^Mo ?26$/);
  await expect(weekButton(app, 44)).toBeVisible();
  await swipe(app, RIGHT);
  await expect(shownDay(page)).toHaveText("Sonst.");
  await expect(weekButton(app, 43)).toBeVisible();
});

test("in the general view a swipe ends at the first and the last day", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  await app.tab("Allgemein").tap();
  await app.tab("Mo").tap();
  await swipe(app, RIGHT);
  await expect(shownDay(page)).toHaveText("Mo");
  await app.tab("Sonst.").tap();
  await swipe(app, LEFT, app.block("SEM"));
  await expect(shownDay(page)).toHaveText("Sonst.");
});

test("only a swipe to the side moves on, whichever way it ends", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  const on = hour(app, "10:00");
  await expect(shownDay(page)).toHaveText(/^Mi/);
  // Too short; steep; up first and then to the side; given up by the browser
  await drag(on, [
    [200, 400],
    [170, 400],
    [151, 400],
  ]);
  await drag(on, [
    [200, 400],
    [170, 370],
    [120, 320],
  ]);
  await drag(on, [
    [200, 400],
    [200, 370],
    [60, 370],
  ]);
  await drag(
    on,
    [
      [300, 400],
      [200, 400],
      [100, 400],
    ],
    "touchcancel",
  );
  await expect(shownDay(page)).toHaveText(/^Mi/);
  await drag(on, [
    [200, 400],
    [170, 400],
    [150, 400],
  ]);
  await expect(shownDay(page)).toHaveText(/^Do/);
});

test("a finger down inside the details' drawer leaves the day as it is", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  await app.block("PHY SU").tap();
  await drag(details(app).getByRole("heading", { name: "PHY" }), [
    [300, 600],
    [200, 600],
    [80, 600],
  ]);
  await page.keyboard.press("Escape");
  await expect(details(app)).toHaveCount(0);
  await expect(shownDay(page)).toHaveText(/^Mi/);
});

test("a real swipe of a finger moves on, one up or down scrolls the hours", async ({
  app,
  page,
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Playwright has real touches in Chromium only",
  );
  await app.open({
    profiles: plan([
      subject("KURZ", { repeat: weekly("wednesday", "A", "08:00–08:30") }),
    ]),
  });
  const touch = await page.context().newCDPSession(page);
  const finger = async (from: [number, number], by: [number, number]) => {
    const send = (type: "touchStart" | "touchMove" | "touchEnd", share = 0) =>
      touch.send("Input.dispatchTouchEvent", {
        type,
        touchPoints:
          type === "touchEnd"
            ? []
            : [{ x: from[0] + by[0] * share, y: from[1] + by[1] * share }],
      });
    await send("touchStart");
    for (let i = 1; i <= 8; i++) await send("touchMove", i / 8);
    await send("touchEnd");
  };
  const eight = hour(app, "08:00");
  await expect(eight).toBeInViewport();
  await finger([200, 500], [30, -250]);
  await expect(eight).not.toBeInViewport();
  await expect(shownDay(page)).toHaveText(/^Mi/);
  await finger([300, 400], [-200, 10]);
  await expect(shownDay(page)).toHaveText(/^Do/);
});

test("arrows, Home and End pick the day in the bar, with one stop for Tab", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  await app.tab(/^Mi/).focus();
  for (const [key, day] of [
    ["ArrowRight", /^Do/],
    ["End", "Sonst."],
    ["ArrowRight", /^Mo/],
    ["ArrowLeft", "Sonst."],
    ["Home", /^Mo/],
  ] as const) {
    await page.keyboard.press(key);
    await expect(shownDay(page)).toHaveText(day);
    await expect(shownDay(page)).toBeFocused();
  }
  await expect(dayBar(page).locator("[tabindex='0']")).toHaveCount(1);
});

test("“Sonstige” is a day of its own: weekend, early and late, without a weekday", async ({
  app,
  page,
}) => {
  await app.open({ profiles: plan(OTHERS) });
  await app.showDay("Sonst.");
  await expect(app.grid.getByRole("button")).toHaveCount(4);
  await expect(hour(app, "08:00")).toHaveCount(0);
  await app.button("Nächste Woche").tap();
  await expect(app.block("SAM")).toHaveCount(0);
  await expect(app.grid.getByRole("button")).toHaveCount(3);
  await expectNoScrolling(page);
});

test("an empty “Sonstige” says so", async ({ app }) => {
  await app.open({
    profiles: plan([
      subject("MA3", { repeat: weekly("monday", "A", "08:00–09:30") }),
    ]),
  });
  await app.showDay("Sonst.");
  await expect(app.grid.getByText("Nichts an anderen Tagen")).toBeVisible();
});

test("a long list under “Sonstige” scrolls, the page does not", async ({
  app,
  page,
}) => {
  const dates = Array.from({ length: 14 }, (_, i) =>
    subject(`LAB${i}`, {
      repeat: dated([`2026-11-${String(i + 10)}`], "08:00–09:30", "WE.1"),
    }),
  );
  await app.open({ profiles: plan(dates) });
  await app.tab("Allgemein").tap();
  await app.showDay("Sonst.");
  await app.block("LAB13").scrollIntoViewIfNeeded();
  await expect(app.block("LAB13")).toBeInViewport({ ratio: 1 });
  await expectNoScrolling(page);
});

test("the details are a drawer over the whole width that a press can close", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  await app.block("PHY SU").tap();
  const drawer = await resting(details(app));
  expect(drawer.width).toBe(390);
  expect(drawer.y + drawer.height).toBeCloseTo(844, 0);
  await app.button("In der Gruppenwahl zeigen").tap();
  await expect(page.getByRole("heading", { name: "Gruppen" })).toBeVisible();
  await expect(details(app)).toHaveCount(0);
  await app.backToGrid();
  await expect(shownDay(page)).toHaveText(/^Mi/);
});

test("the days keep their place when the next classes are jumped to", async ({
  app,
  page,
}) => {
  await app.open({
    profiles: plan([subject("SEM", { repeat: dated(["2026-11-12"]) })]),
  });
  await app.button("Zur Woche ab 9.11.").tap();
  await expect(shownDay(page)).toHaveText(/^Do ?12$/);
  await expect(app.block("SEM")).toBeVisible();
});

test("the card over an empty grid lies under the pages of the panels", async ({
  app,
  page,
}) => {
  await app.open({
    profiles: plan([subject("SEM", { repeat: dated(["2026-11-12"]) })]),
  });
  const button = await resting(app.button("Zur Woche ab 9.11."));
  await app.openPanel("Gruppen");
  await expect
    .poll(() =>
      page.evaluate(
        ({ x, y }) => document.elementFromPoint(x, y)?.textContent ?? "",
        { x: button.x + button.width / 2, y: button.y + button.height / 2 },
      ),
    )
    .not.toContain("Zur Woche ab");
});

test("an all-day event has the room of the hours, too", async ({ app }) => {
  await app.open({ profiles: PLAN_A });
  await app.showDay("Do");
  const chip = await resting(
    app.grid.getByRole("button", { name: /Rückmeldung/ }),
  );
  const hours = await resting(hour(app, "08:00"));
  expect(chip.x).toBeLessThanOrEqual(hours.x);
});

test("“Zu heute springen” says to a screen reader what it did, also where only the day changes", async ({
  app,
  page,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await app.tab(/^Do/).click();
  await app.press(app.button("Zu heute springen"));
  await expect(app.tab(/^Mi/)).toHaveAttribute("aria-selected", "true");
  await expect(
    page.locator("[role=status], [role=alert], :focus").filter({
      hasText: /\b(Mi|Mittwoch|heute)\b/i,
    }),
  ).not.toHaveCount(0);
});
