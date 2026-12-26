import { expect, test, WITHOUT_MOTION } from "./app";
import { BEI3, profile, subject, weekly } from "./data";
import { details, hour, hourHeight, plan, resting } from "./grid";
import { comeBackAt, weekButton } from "./time";

test.use(WITHOUT_MOTION);

const PLAN_A = [profile("Plan A", [BEI3])];

test("the weeks are leafed through, and left for today again", async ({
  app,
}) => {
  await app.open({ profiles: PLAN_A });
  await app.showDay("Do");
  await expect(weekButton(app, 43)).toBeVisible();
  await expect(app.block("PHY Pr · 2.1")).toBeVisible();

  await app.press(app.button("Nächste Woche"));
  await expect(weekButton(app, 44)).toBeVisible();
  await expect(app.block("PHY Pr · 2.2")).toBeVisible();
  await expect(app.block("PHY Pr · 2.1")).toHaveCount(0);
  await app.press(app.button("Vorherige Woche"));
  await app.press(app.button("Vorherige Woche"));
  await expect(weekButton(app, 42)).toBeVisible();

  await app.press(app.button("Zu heute springen"));
  await expect(weekButton(app, 43)).toBeVisible();
  await expect(app.button("Zu heute springen")).toBeDisabled();
});

test("a day in the calendar opens its week, “Diese Woche” leads back", async ({
  app,
}) => {
  await app.open({ profiles: PLAN_A });
  await app.press(weekButton(app, 43));
  const calendar = app.page.getByRole("dialog", { name: "Woche wählen" });
  const thisWeek = app.button("Diese Woche", calendar);
  await expect(thisWeek).toBeDisabled();
  await app.press(app.button(/nächste[nr] Monat/i, calendar));
  await expect(calendar.getByText("November 2026")).toBeVisible();
  await app.press(calendar.getByRole("gridcell", { name: /\b15\. November/ }));
  await expect(calendar).toHaveCount(0);
  await expect(weekButton(app, 46)).toBeVisible();

  await app.press(weekButton(app, 46));
  await app.press(thisWeek);
  await expect(calendar).toHaveCount(0);
  await expect(weekButton(app, 43)).toBeVisible();
});

test("the calendar counts its weeks as the app does, over the turn of the year", async ({
  app,
}) => {
  await app.page.clock.setFixedTime("2026-12-30T10:00:00+01:00");
  await app.open({ profiles: PLAN_A });
  await app.press(weekButton(app, 53));
  const calendar = app.page.getByRole("dialog", { name: "Woche wählen" });
  await expect(calendar.getByText("Dezember 2026")).toBeVisible();
  await expect(calendar.getByText("53", { exact: true })).toBeVisible();
  await app.press(app.button(/nächste[nr] Monat/i, calendar));
  await app.press(calendar.getByRole("gridcell", { name: /\b4\. Januar/ }));
  await expect(weekButton(app, 1)).toBeVisible();
});

test("a press shows the details, Esc closes them", async ({ app, page }) => {
  await app.open({ profiles: PLAN_A });
  await app.showDay("Mi");
  await app.press(app.block("PHY SU"));
  await expect(
    details(app).getByRole("heading", { name: "PHY" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(details(app)).toHaveCount(0);
});

test("a press outside closes the details", async ({
  app,
  page,
  browserName,
}) => {
  test.skip(
    !!process.env.OLD && app.phone && browserName === "firefox",
    "the old drawer mostly ignores it there",
  );
  await app.open({ profiles: PLAN_A });
  await app.showDay("Mi");
  await app.press(app.block("PHY SU"));
  await expect(details(app)).toBeVisible();
  if (app.phone) await page.touchscreen.tap(195, 20);
  else await page.mouse.click(700, 20);
  await expect(details(app)).toHaveCount(0);
});

test("a class opened by the keyboard gives the focus to its details and gets it back", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  await app.showDay("Mi");
  for (const key of ["Enter", "Space"]) {
    await app.block("PHY SU").press(key);
    await expect(details(app)).toBeVisible();
    await expect
      .poll(() =>
        details(app).evaluate((one) => one.contains(document.activeElement)),
      )
      .toBe(true);
    await page.keyboard.press("Escape");
    await expect(details(app)).toHaveCount(0);
    await expect(app.block("PHY SU")).toBeFocused();
  }
});

test("a class stands at its hours, as wide as its day, 2px off the lines", async ({
  app,
}) => {
  await app.open({ profiles: PLAN_A });
  await app.showDay("Mi");
  const block = await resting(app.block("PHY SU"));
  const height = await hourHeight(app);
  const nine = await resting(hour(app, "09:00"));
  expect(block.y).toBeCloseTo(nine.y + nine.height / 2 + 1, 0);
  expect(block.height).toBeCloseTo(1.5 * height - 2, 0);
  if (app.phone) {
    expect(block.x).toBeGreaterThan(nine.x + nine.width);
    expect(block.width).toBeGreaterThan(280);
  }
});

test("classes at the same time stand side by side, 2px apart", async ({
  app,
}) => {
  await app.open({
    profiles: plan([
      subject("AAA", { repeat: weekly("wednesday", "A", "10:00–11:30") }),
      subject("BBB", { repeat: weekly("wednesday", "A", "10:30–12:00") }),
      subject("CCC", { repeat: weekly("wednesday", "A", "11:30–13:00") }),
    ]),
  });
  await app.showDay("Mi");
  const [a, b, c] = [
    await resting(app.block("AAA")),
    await resting(app.block("BBB")),
    await resting(app.block("CCC")),
  ];
  expect(b.x - (a.x + a.width)).toBeCloseTo(2, 0);
  expect(b.width).toBeCloseTo(a.width, 0);
  expect(c.x, "takes the lane that is free again").toBeCloseTo(a.x, 0);
  expect(c.y - (a.y + a.height)).toBeCloseTo(2, 0);
});

test("the red line shows the time, over the classes, and is no obstacle", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  await app.showDay("Mi");
  const block = await resting(app.block("PHY SU"));
  const ten = await resting(hour(app, "10:00"));
  const y = ten.y + ten.height / 2;
  const x = block.x + block.width / 2;
  if (app.phone) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  await expect(
    details(app).getByRole("heading", { name: "PHY" }),
  ).toBeVisible();
});

test("the hours stay where they are from week to week and between the views", async ({
  app,
}) => {
  await app.open({
    profiles: plan([
      subject("KURZ", { repeat: weekly("wednesday", "G", "10:00–10:45") }),
      subject("LANG", { repeat: weekly("wednesday", "A", "14:00–15:30") }),
    ]),
  });
  await app.showDay("Mi");
  const at = async () => [
    (await resting(hour(app, "08:00"))).y,
    await hourHeight(app),
  ];
  const before = await at();
  await app.press(app.button("Nächste Woche"));
  await expect(app.block("KURZ")).toBeVisible();
  expect(await at()).toEqual(before);
  await app.press(app.tab("Allgemein"));
  await expect(app.tab("Alle Wochen")).toBeVisible();
  expect(await at()).toEqual(before);
  await app.press(app.tab("Ungerade KW"));
  await expect(app.block("KURZ")).toHaveCount(0);
  expect(await at()).toEqual(before);
});

test("an all-day event opens the list of its days, and has the focus back after", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  await app.showDay("Do");
  const chip = app.grid.getByRole("button", { name: /Rückmeldung/ });
  await app.press(chip);
  const list = page.getByRole("dialog", { name: /^Ganztägig: Do/ });
  await expect(list.getByText("22.–23.10.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(chip).toBeFocused();
});

test("the grid goes on with the clock when the app is looked at again", async ({
  app,
}) => {
  await app.open({ profiles: PLAN_A });
  await expect(weekButton(app, 43)).toBeVisible();
  await comeBackAt(app, "2026-10-26T08:30:00+01:00");
  await expect(weekButton(app, 44)).toBeVisible();
  await expect(app.block("MA3 SU")).toBeVisible();
});
