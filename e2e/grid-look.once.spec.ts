import AxeBuilder from "@axe-core/playwright";
import type { Locator } from "@playwright/test";

import { expect, test, WITHOUT_MOTION, type App } from "./app";
import { BEI3, CATALOG, profile, subject, weekly } from "./data";
import { CROWDED, details, hour, plan, resting } from "./grid";

const PLAN_A = [profile("Plan A", [BEI3])];

const KINDS = [
  ["SU", "--kind-su"],
  ["Ue", "--kind-ue"],
  ["Pr", "--kind-pr"],
  ["Tu", "--kind-tu"],
  ["S", "--kind-s"],
  ["WF", "--kind-wf"],
] as const;

/** What a colour's name stands for just now, as the browser writes it */
const token = (app: App, name: string) =>
  app.page.evaluate((name) => {
    const probe = document.body.appendChild(document.createElement("i"));
    probe.style.color = `var(${name})`;
    const { color } = getComputedStyle(probe);
    probe.remove();
    return color;
  }, name);

const styleOf = (app: App, block: string) =>
  app.block(block).evaluate((one) => {
    const style = getComputedStyle(one);
    return {
      ground: style.backgroundColor,
      border: style.borderTopColor,
      line: style.borderTopStyle,
      radius: style.borderTopLeftRadius,
      size: style.fontSize,
    };
  });

for (const colorScheme of ["light", "dark"] as const)
  test.describe(colorScheme, () => {
    test.use({ colorScheme, ...WITHOUT_MOTION });

    test("a class has the colour of its kind", async ({ app }) => {
      await app.open({
        profiles: plan(
          KINDS.map(([kind], i) =>
            subject(`K${i}`, {
              kind: [kind],
              repeat: weekly(
                i < 5
                  ? ["monday", "tuesday", "wednesday", "thursday", "friday"][i]!
                  : "monday",
                "A",
                i < 5 ? "08:00–09:30" : "12:00–13:30",
              ),
            }),
          ),
        ),
      });
      for (const [i, [, name]] of KINDS.entries())
        expect(await styleOf(app, `K${i}`)).toEqual({
          ground: await token(app, name),
          border: await token(app, `${name}-border`),
          line: "solid",
          radius: "6px",
          size: "12px",
        });
    });

    test("grid, details and bar are readable", async ({ app, page }) => {
      await page.setViewportSize({ width: 834, height: 1194 });
      await app.open({
        profiles: plan([
          ...BEI3.subjects.subjects,
          ...CROWDED,
          subject("HALB", { repeat: weekly("friday", "SH1", "12:00–13:30") }),
        ]),
      });
      await expect(app.block("PHY Pr")).toBeVisible();
      const look = async () =>
        (
          await new AxeBuilder({ page })
            .withRules(["color-contrast", "button-name", "nested-interactive"])
            .analyze()
        ).violations.map(({ id, nodes }) => [id, nodes[0]!.html]);
      expect(await look()).toEqual([]);
      await app.tab("Allgemein").click();
      await expect(app.tab("Alle Wochen")).toBeVisible();
      expect(await look()).toEqual([]);
      await app.block("MA3 SU").click();
      await expect(details(app)).toBeVisible();
      expect(await look()).toEqual([]);
    });

    test("that the weeks of a class are not clear is readable on each kind", async ({
      app,
      page,
    }) => {
      const days = ["monday", "tuesday", "friday"] as const;
      await app.open({
        profiles: plan(
          KINDS.map(([kind], i) =>
            subject(`K${i}`, {
              kind: [kind],
              repeat: weekly(
                days[i % 3]!,
                "SH1",
                i < 3 ? "08:00–09:30" : "12:00–13:30",
              ),
            }),
          ),
        ),
      });
      await expect(app.block("K5 WF Zeitraum unklar")).toBeVisible();
      const { violations } = await new AxeBuilder({ page })
        .withRules("color-contrast")
        .analyze();
      expect(
        violations.flatMap(({ nodes }) => nodes.map(({ html }) => html)),
      ).toEqual([]);
    });
  });

test.describe("with the colours of a contrast theme", () => {
  test.use({
    contextOptions: {
      ...WITHOUT_MOTION.contextOptions,
      forcedColors: "active",
    },
  });

  const groundOf = (one: Locator) =>
    one.evaluate((one) => getComputedStyle(one).backgroundColor);

  test("now, today and the hours are still to be seen", async ({
    app,
    page,
  }) => {
    await app.open({ profiles: PLAN_A });
    const ground = await groundOf(page.locator("body"));
    const line = app.grid.locator(".bg-destructive").first();
    for (const one of [
      line,
      line.locator(".bg-destructive").first(),
      app.grid.locator("[aria-current=date]"),
      hour(app, "10:00").locator("..").locator(".bg-grid"),
    ])
      expect(await groundOf(one)).not.toBe(ground);
  });

  test("a class that a link of the notes leads to is still marked", async ({
    app,
  }) => {
    await app.open({
      profiles: PLAN_A,
      notes: "Test @[2026-10-22 10:00 PHY Pr 2.1]",
    });
    const block = app.block("PHY Pr · 2.1");
    const looks = () =>
      block.evaluate((one) => {
        const style = getComputedStyle(one);
        return [
          style.boxShadow,
          style.outlineStyle,
          style.borderTopWidth,
          style.borderTopColor,
          style.backgroundColor,
        ].join();
      });
    await expect(block).toBeVisible();
    const before = await looks();
    await app.button(/^PHY Pr/, app.notes).click();
    await expect
      .poll(looks, { timeout: 1500, intervals: [50] })
      .not.toBe(before);
  });

  test("the calendar shows the week and today", async ({ app, page }) => {
    await app.open({ profiles: PLAN_A });
    await app.button(/KW 43/).click();
    const calendar = page.getByRole("dialog", { name: "Woche wählen" });
    const day = (date: string) =>
      calendar.getByRole("gridcell", { name: new RegExp(`\\b${date}`) });
    await expect(day("20. Oktober")).toBeVisible();
    const ground = await groundOf(page.locator("body"));
    expect(await groundOf(day("20. Oktober"))).not.toBe(ground);
    expect(await groundOf(day("21. Oktober"))).not.toBe(ground);
    await expect(day("21. Oktober")).toHaveCSS(
      "text-decoration-line",
      "underline",
    );
  });
});

// A4 at 96 px an inch, less the margins
for (const [way, viewport] of [
  ["on its side", { width: 1047, height: 718 }],
  ["upright", { width: 718, height: 1047 }],
] as const)
  test.describe(`on paper, ${way}`, () => {
    test.use({ viewport });

    test("no class is missing, also where they are too many for one sheet", async ({
      app,
      page,
    }) => {
      await app.open({
        profiles: plan([
          subject("KURZ", {
            repeat: weekly("tuesday", "A", "08:00–08:30", "WE.101"),
          }),
          subject("SPAET", {
            repeat: weekly("friday", "A", "17:15–18:45", "WE.102"),
          }),
          ...Array.from({ length: 30 }, (_, i) =>
            subject(`BLOCK${i}`, {
              repeat: weekly("other", "A", "08:00–09:30", "WE.103"),
            }),
          ),
        ]),
      });
      await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
      await page.emulateMedia({ media: "print" });
      // Nobody scrolls on paper: what a box cuts off is gone.
      const cutOffBy = (name: string) =>
        app.block(name).evaluate((block) => {
          const { bottom } = block.getBoundingClientRect();
          let box = block.parentElement;
          for (; box && box !== document.body; box = box.parentElement)
            if (
              getComputedStyle(box).overflowY !== "visible" &&
              box.getBoundingClientRect().bottom < bottom - 1
            )
              return Math.round(bottom - box.getBoundingClientRect().bottom);
          return 0;
        });
      for (const name of ["SPAET", "BLOCK29"]) {
        await expect(app.block(name)).toBeVisible();
        await expect.poll(() => cutOffBy(name), { timeout: 2000 }).toBe(0);
      }
    });
  });

test("on paper no class is missing, however small the window is", async ({
  app,
  page,
}) => {
  await app.open({
    profiles: plan(
      Array.from({ length: 30 }, (_, i) =>
        subject(`BLOCK${i}`, {
          repeat: weekly("other", "A", "08:00–09:30", "WE.103"),
        }),
      ),
    ),
  });
  const sheets = async (width: number, height: number) => {
    await page.setViewportSize({ width, height });
    await expect(app.grid).toBeVisible();
    const file = await page.pdf({ format: "A4" });
    return file.toString("latin1").match(/\/Type \/Page\b/g)!.length;
  };
  const all = await sheets(1000, 844);
  expect(all).toBeGreaterThan(1);
  expect(await sheets(390, 844), "a phone").toBe(all);
  expect(await sheets(1440, 400), "a low window").toBe(all);
});

test("on paper no class loses its group, however long its name is", async ({
  app,
  page,
}) => {
  // A browser lays out the sheet without asking any observer again.
  await page.addInitScript(() => {
    const Observer = window.ResizeObserver;
    window.ResizeObserver = class extends Observer {
      constructor(speak: ResizeObserverCallback) {
        super((...all) => matchMedia("print").matches || speak(...all));
      }
    };
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await app.open({
    profiles: plan([
      subject("Elektrische Messtechnik und Sensorik", {
        group: "4.1",
        repeat: weekly("tuesday", "A", "11:30–13:00", "KA.101"),
      }),
    ]),
  });
  const block = app.block("Elektrische");
  await expect(block).toBeVisible();
  await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
  await page.emulateMedia({ media: "print" });
  // A4 across, less 1 cm on each side
  await page.setViewportSize({ width: 1047, height: 718 });
  const group = (await block.getByText("· 4.1").boundingBox())!;
  const { y, height } = (await block.boundingBox())!;
  expect(group.y + group.height).toBeLessThanOrEqual(y + height);
});

test("on paper the names of the days stand above the hours, wherever the grid was scrolled to", async ({
  app,
  page,
}) => {
  await page.setViewportSize({ width: 1000, height: 400 });
  await app.open({
    profiles: plan([
      subject("MA3", { repeat: weekly("wednesday", "A", "08:00–09:30") }),
    ]),
  });
  await app.block("MA3").evaluate((block) => {
    const scroller = block.closest("[data-grid]")!.firstElementChild!;
    scroller.scrollTop = 200;
  });
  await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
  await page.emulateMedia({ media: "print" });
  const head = app.grid.getByText("Mi", { exact: true });
  const { y, height } = (await head.boundingBox())!;
  expect(y + height).toBeLessThan((await app.block("MA3").boundingBox())!.y);
  await expect(app.grid.locator(".sticky")).toHaveCSS("position", "static");
});

test("on paper the line of now rubs out no name", async ({ app, page }) => {
  await app.open({
    profiles: plan([
      subject("MA3", { repeat: weekly("wednesday", "A", "09:45–11:15") }),
    ]),
  });
  await expect(app.block("MA3")).toBeVisible();
  await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
  await page.emulateMedia({ media: "print" });
  // Printed without grounds, as browsers do unless told otherwise, a ground is white: the line has to go or keep its red.
  const rubsOut = await app.grid
    .locator(".bg-destructive")
    .evaluateAll((all) =>
      all.some(
        (one) =>
          one.checkVisibility() &&
          getComputedStyle(one).printColorAdjust !== "exact",
      ),
    );
  expect(rubsOut).toBe(false);
  await expect(app.grid.locator(".bg-grid").first()).toHaveCSS(
    "print-color-adjust",
    "exact",
  );
});

test.describe("at rest", () => {
  test.use(WITHOUT_MOTION);

  test("of several kinds the one that says most gives the colour", async ({
    app,
  }) => {
    const both = (name: string, day: string, ...kind: string[]) =>
      subject(name, { kind, repeat: weekly(day, "A", "08:00–09:30") });
    await app.open({
      profiles: plan([
        both("AAA", "monday", "SU", "Ue"),
        both("BBB", "tuesday", "Ue", "Pr"),
        both("CCC", "wednesday", "SU", "WF"),
        both("DDD", "thursday", "S", "Tu"),
      ]),
    });
    for (const [block, name] of [
      ["AAA", "--kind-ue"],
      ["BBB", "--kind-pr"],
      ["CCC", "--kind-wf"],
      ["DDD", "--kind-tu"],
    ] as const)
      expect((await styleOf(app, block)).ground).toBe(await token(app, name));
  });

  test("several classes in one block have a dashed border and no kind's colour", async ({
    app,
    page,
  }) => {
    await page.setViewportSize({ width: 834, height: 1194 });
    await app.open({ profiles: plan(CROWDED) });
    const { ground, line } = await styleOf(app, "Mehrere");
    expect(line).toBe("dashed");
    expect(ground).toBe(await token(app, "--surface"));
  });

  test("text in a block and the hours are 12px, times and rooms in Geist Mono", async ({
    app,
  }) => {
    await app.open({ profiles: PLAN_A });
    for (const one of [app.grid.getByText("KA.101"), hour(app, "10:00")]) {
      await expect(one).toHaveCSS("font-size", "12px");
      await expect(one).toHaveCSS("font-family", /Geist Mono/);
    }
    await expect(app.block("MA3 SU")).toHaveCSS("line-height", "16px");
  });

  test("the lines of a block stand in its middle", async ({ app }) => {
    await app.open({ profiles: PLAN_A });
    const block = await resting(app.block("MA3 SU"));
    const room = await resting(app.grid.getByText("KA.101"));
    expect(room.x + room.width / 2).toBeCloseTo(block.x + block.width / 2, 0);
  });
});

test.describe("moving", () => {
  test.use({ catalog: CATALOG });

  /** How far beside its place a class stood on its way there, to the left and to the right */
  const wayOf = async (app: App, button: string, block: string) => {
    const name = app.block(block).getByText(block.split(" ")[0]!).first();
    await app.button(button).evaluate((one: HTMLElement) => one.click());
    const xs = await name.evaluate(async (one) => {
      const seen: number[] = [];
      const start = performance.now();
      while (performance.now() - start < 5000) {
        seen.push(one.getBoundingClientRect().x);
        if (seen.length > 5 && document.getAnimations().length === 0) break;
        const { length } = seen;
        if (length > 60 && seen.slice(-30).every((x) => x === seen[length - 1]))
          break;
        await new Promise(requestAnimationFrame);
      }
      return seen;
    });
    const end = xs.at(-1)!;
    return { left: end - Math.min(...xs), right: Math.max(...xs) - end };
  };

  test("a later week comes in from the right, an earlier one from the left", async ({
    app,
  }) => {
    await app.open({ profiles: PLAN_A });
    await resting(app.block("MA3 Ue · 2.1"));
    const later = await wayOf(app, "Nächste Woche", "MA3 Ue · 2.1");
    expect(later.right).toBeGreaterThan(4);
    expect(later.left).toBeLessThan(4);
    const earlier = await wayOf(app, "Vorherige Woche", "MA3 Ue · 2.1");
    expect(earlier.left).toBeGreaterThan(4);
    expect(earlier.right).toBeLessThan(4);
  });

  test("a day picked on a phone changes the colour of its text at once", async ({
    app,
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await app.open({ profiles: PLAN_A });
    const colour = (day: RegExp, press = false) =>
      app.tab(day).evaluate(async (tab, press) => {
        if (press) {
          (tab as HTMLElement).click();
          await new Promise(requestAnimationFrame);
        }
        return getComputedStyle(tab).color;
      }, press);
    const picked = await colour(/^Mi/);
    expect(await colour(/^Fr/)).not.toBe(picked);
    expect(await colour(/^Fr/, true)).toBe(picked);
  });

  test.describe("not", () => {
    test.use(WITHOUT_MOTION);

    test("where the device asks for less of it", async ({ app }) => {
      await app.open({ profiles: PLAN_A });
      await resting(app.block("MA3 Ue · 2.1"));
      const way = await wayOf(app, "Nächste Woche", "MA3 Ue · 2.1");
      expect(way.left + way.right).toBeLessThan(1);
    });
  });
});

test.describe("with text of 200 % on a phone", () => {
  // All sizes there grow with the text: that is the same as a phone of 360 px that shrinks.
  test.use({ viewport: { width: 180, height: 370 }, hasTouch: true });

  test("an empty profile says that it is, and the way on can be pressed", async ({
    app,
  }) => {
    await app.open({
      profiles: [profile("Plan A", []), profile("Plan B", [BEI3])],
    });
    for (const one of [
      app.page.getByRole("heading", { name: "„Plan A“ hat noch keine" }),
      app.button("Stundenplan hinzufügen"),
    ]) {
      await one.scrollIntoViewIfNeeded();
      await expect.soft(one).toBeInViewport({ ratio: 0.99 });
      // Nothing lies over it.
      await one.click({ trial: true });
    }
  });
});
