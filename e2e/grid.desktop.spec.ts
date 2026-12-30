import { expect, test, WITHOUT_MOTION, type App } from "./app";
import { BEI3, DATES, profile, subject, weekly } from "./data";
import { CROWDED, details, expectInWindow, plan, resting } from "./grid";

test.use(WITHOUT_MOTION);

const PLAN_A = [profile("Plan A", [BEI3])];

const opacity = (app: App, block: string) =>
  app.block(block).evaluate((one) => Number(getComputedStyle(one).opacity));

const hasRing = (app: App, block: string) =>
  app
    .block(block)
    .evaluate((one) =>
      / 0px 0px 0px 1px/.test(getComputedStyle(one).boxShadow),
    );

test("the details open beside the pressed point and leave the grid in use", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  const block = await resting(app.block("MA3 SU"));
  const point = { x: block.x + 40, y: block.y + 30 };
  await page.mouse.click(point.x, point.y);
  const popup = await resting(details(app));
  expect(popup.x).toBeCloseTo(point.x + 8, 0);
  expect(popup.y).toBeCloseTo(point.y, 0);
  expect(popup.width).toBe(320);

  await app.button("Nächste Woche").click();
  await expect(details(app)).toHaveCount(0);
});

test("a second press on a class closes its details, one on another shows that one's", async ({
  app,
}) => {
  await app.open({ profiles: PLAN_A });
  await app.block("PHY Pr").click();
  await expect(details(app).getByText("Do 10:00–11:30")).toBeVisible();
  await app.block("MA3 SU").click();
  await expect(details(app)).toHaveCount(1);
  await expect(details(app).getByText("Mo 08:00–09:30")).toBeVisible();
  await app.block("MA3 SU").click({ position: { x: 5, y: 5 } });
  await expect(details(app)).toHaveCount(0);
});

for (const [what, opener] of [
  ["the weeks", /KW \d+/],
  ["the profiles", "Plan A: Profil wechseln und exportieren"],
] as const)
  test(`a second press on the button of ${what} closes what the first has opened`, async ({
    app,
  }) => {
    await app.open({ profiles: PLAN_A });
    const button = app.button(opener);
    // Two quick presses on one spot would be a double press.
    await button.click({ position: { x: 10, y: 10 } });
    await expect(app.dialog).toBeVisible();
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await button.click({ position: { x: 40, y: 10 } });
    await expect(app.dialog).toHaveCount(0);
  });

test("pressed with the mouse, the details leave the focus where it is", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  await app.button("Nächste Woche").focus();
  await app.block("PHY SU").click();
  await expect(details(app)).toBeVisible();
  await expect(app.button("Nächste Woche")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(details(app)).toHaveCount(0);
});

test("a pointer drawn away from a class opens nothing", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  const { x, y } = await resting(app.block("PHY SU"));
  await page.mouse.move(x + 20, y + 20);
  await page.mouse.down();
  await page.mouse.move(x + 40, y + 60, { steps: 4 });
  await page.mouse.up();
  await app.block("MA3 SU").click();
  await expect(details(app)).toHaveCount(1);
  await expect(details(app).getByText("Mo 08:00–09:30")).toBeVisible();
});

test("the mouse over a class rings all of its name, and the ring goes with it", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  await app.block("MA3 SU").hover();
  await expect.poll(() => hasRing(app, "MA3 SU")).toBe(true);
  await expect.poll(() => hasRing(app, "MA3 Ue · 2.2")).toBe(true);
  expect(await hasRing(app, "PHY SU")).toBe(false);
  expect(await opacity(app, "PHY SU")).toBe(1);
  await page.mouse.move(720, 890);
  await expect.poll(() => hasRing(app, "MA3 Ue · 2.2")).toBe(false);
});

test("a week that changes under a resting mouse leaves no ring behind", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  await app.button("Nächste Woche").focus();
  await app.block("PHY Pr · 2.1").hover();
  await expect.poll(() => hasRing(app, "PHY SU")).toBe(true);
  await page.keyboard.press("Enter");
  await expect(app.block("PHY Pr · 2.2")).toBeVisible();
  await page.mouse.move(720, 890);
  await expect.poll(() => hasRing(app, "PHY SU")).toBe(false);
});

test("a group under the mouse or the focus keeps its classes, the others fade", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  await app.openPanel("Gruppen");
  await app.button("2.1").hover();
  await expect.poll(() => opacity(app, "MA3 SU")).toBeCloseTo(0.3, 1);
  expect(await opacity(app, "MA3 Ue · 2.1")).toBe(1);
  expect(await opacity(app, "PHY Pr · 2.1")).toBe(1);
  await expect.poll(() => opacity(app, "MA3 Ue · 2.2")).toBeCloseTo(0.3, 1);
  await page.mouse.move(400, 890);
  await expect.poll(() => opacity(app, "MA3 SU")).toBe(1);

  await app.button("2.1").focus();
  await page.keyboard.press("Tab");
  await expect(app.button("2.2")).toBeFocused();
  await expect.poll(() => opacity(app, "MA3 Ue · 2.1")).toBeCloseTo(0.3, 1);
  expect(await opacity(app, "MA3 Ue · 2.2")).toBe(1);
  await app.button("Schließen").click();
  await expect.poll(() => opacity(app, "MA3 Ue · 2.1")).toBe(1);
});

test("a dialog opened from the details gives the focus back to the class", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  await expect(app.notes).toBeVisible();
  for (const action of ["Termin bearbeiten", "Termin kopieren"]) {
    await app.block("MA3 SU").click();
    await app.button(action).click();
    await expect(details(app)).toHaveCount(0);
    await expect(app.dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(app.dialog).toHaveCount(0);
    await expect(app.block("MA3 SU")).toBeFocused();
  }
});

test("a class switched off by the keyboard leaves the focus in the grid", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  await app.block("MA3 Ue · 2.1").press("Enter");
  await app.button("Termin ausschalten").press("Enter");
  await expect(app.block("MA3 Ue · 2.1")).toHaveCount(0);
  await expect
    .poll(() =>
      app.grid.evaluate((one) => one.contains(document.activeElement)),
    )
    .toBe(true);
  await page.keyboard.press("Tab");
  await expect
    .poll(() =>
      app.grid.evaluate((one) => one.contains(document.activeElement)),
    )
    .toBe(true);
});

test("several classes in one block come as a list, a press leads to the details", async ({
  app,
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await app.open({ profiles: plan(CROWDED), notes: "@[PHY SU]" });
  await app.block("Mehrere").click();
  const list = page.getByRole("dialog", { name: "Termine zur selben Zeit" });
  await expect(list.getByRole("button")).toHaveText([
    /^ELT ?SU · 08:00–09:30$/,
    /^PHY ?SU · 08:30–10:30$/,
  ]);
  await expect(
    app
      .button(/^PHY/, list)
      .getByRole("img", { name: "In den Notizen erwähnt" }),
  ).toBeVisible();
  await app.button(/^PHY/, list).click();
  await expect(
    details(app).getByRole("heading", { name: "PHY" }),
  ).toBeVisible();
  await expect(list).toHaveCount(0);
});

test("a list picked from by the keyboard keeps the focus in the popup", async ({
  app,
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await app.open({ profiles: plan(CROWDED) });
  await app.block("Mehrere").press("Enter");
  const list = page.getByRole("dialog", { name: "Termine zur selben Zeit" });
  await expect(app.button(/^ELT/, list)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(details(app)).toBeVisible();
  await expect
    .poll(() =>
      details(app).evaluate((one) => one.contains(document.activeElement)),
    )
    .toBe(true);
  await page.keyboard.press("Escape");
  await expect(app.block("Mehrere")).toBeFocused();
});

test.describe("with a small window", () => {
  test.use({ viewport: { width: 1100, height: 620 } });

  test("long details stay inside it and scroll to their last button", async ({
    app,
  }) => {
    await app.open({
      profiles: plan([
        subject("MA3", {
          degreeProgram: "B-EI",
          onDemand: true,
          note: "Ein langer Hinweis, der umbricht. ".repeat(12),
          repeat: weekly("friday", "A", "17:00–18:30", "KA.101", "Prof. Gauß"),
        }),
      ]),
    });
    await app.block("MA3").click();
    await expectInWindow(details(app));
    const last = app.button("In der Gruppenwahl zeigen");
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 1 });
    await last.click();
    await expect(
      app.page.getByRole("heading", { name: "Gruppen" }),
    ).toBeVisible();
  });

  test("a long list of all-day events scrolls in its popover, not the page", async ({
    app,
    page,
  }) => {
    const events = Array.from({ length: 16 }, (_, i) => ({
      title: { de: `Ereignis ${i}`, en: `Event ${i}` },
      startDate: "2026-10-20",
      noLectures: false,
    }));
    await app.open({ profiles: PLAN_A, dates: { ...DATES, events } });
    await app.grid.getByRole("button", { name: /^Ganztägig: Di/ }).click();
    const list = page.getByRole("dialog", { name: "Ganztägig: Di" });
    await expectInWindow(list);
    const { x, y } = await resting(list);
    await page.mouse.move(x + 100, y + 100);
    await page.mouse.wheel(0, 2000);
    await expect(list.getByText("Ereignis 15")).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });
});

test("“In der Gruppenwahl zeigen” opens the groups beside the grid", async ({
  app,
  page,
}) => {
  await app.open({ profiles: PLAN_A });
  await app.block("MA3 Ue · 2.2").click();
  await app.button("In der Gruppenwahl zeigen").click();
  await expect(page.getByRole("heading", { name: "Gruppen" })).toBeVisible();
  await expect(app.button("2.2")).toBeInViewport({ ratio: 1 });
  await expect(app.block("MA3 Ue · 2.2")).toBeVisible();
});

test.fail(
  "“In der Gruppenwahl zeigen” leads the keyboard into the groups",
  async ({ app, page }) => {
    await app.open({ profiles: PLAN_A });
    await app.block("MA3 Ue · 2.2").press("Enter");
    await app.button("In der Gruppenwahl zeigen").press("Enter");
    const panel = page.getByRole("region", { name: "Gruppen" });
    await expect(panel).toBeVisible();
    await expect(panel.locator(":focus")).toHaveCount(1);
  },
);

test("a link in the notes lets its classes light up and shows their week", async ({
  app,
}) => {
  await app.open({
    profiles: PLAN_A,
    notes: "Test @[2026-10-29 10:00 PHY Pr 2.2]",
  });
  await app.button(/^PHY Pr/, app.notes).click();
  await expect(app.button(/KW 44/)).toBeVisible();
  const ring = () =>
    app
      .block("PHY Pr · 2.2")
      .evaluate((one) =>
        / 0px 0px 0px 2px/.test(getComputedStyle(one).boxShadow),
      );
  await expect.poll(ring).toBe(true);
  await expect.poll(ring).toBe(false);
});

test.describe("with the colours of a contrast theme", () => {
  test.use({
    contextOptions: {
      ...WITHOUT_MOTION.contextOptions,
      forcedColors: "active",
    },
  });

  test("the hours stand on the ground of the page", async ({ app, page }) => {
    await app.open({ profiles: PLAN_A });
    const hour = page.getByText("10:00", { exact: true });
    const picture = (await hour.screenshot()).toString("base64");
    const ground = await page.evaluate(async (picture) => {
      const image = new Image();
      image.src = `data:image/png;base64,${picture}`;
      await image.decode();
      const canvas = document.createElement("canvas").getContext("2d")!;
      canvas.drawImage(image, 0, 0);
      return [...canvas.getImageData(1, 2, 1, 1).data];
    }, picture);
    expect(ground).toEqual([255, 255, 255, 255]);
  });
});
