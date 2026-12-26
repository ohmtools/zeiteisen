import type { Page } from "@playwright/test";

import { expect, test as base, WITHOUT_MOTION } from "./app";
import { Editor, isInSight, REPEATS } from "./classes";
import { BEI3, dated, profile, subject, timetable, weekly } from "./data";
import { details, expectInWindow, resting } from "./grid";
import { expectFocusIn, hasFocusIn, panel } from "./groups";

const test = base.extend<{ editor: Editor }>({
  editor: async ({ app }, provide) => provide(new Editor(app)),
});
test.use(WITHOUT_MOTION);

const UPRIGHT = { width: 390, height: 844 };
const TURNED = { width: 844, height: 390 };
const DATES = profile("Plan A", [
  timetable("Eigene", [
    subject("SEM", { repeat: dated(["2026-10-21", "2026-10-28"]) }),
  ]),
]);

const twoFrames = (page: Page) =>
  page.evaluate(
    () =>
      new Promise((over) =>
        requestAnimationFrame(() => requestAnimationFrame(over)),
      ),
  );

for (const [from, to] of [
  [UPRIGHT, TURNED],
  [TURNED, UPRIGHT],
])
  test.describe(`${from.width} × ${from.height}, then turned`, () => {
    test.use({ viewport: from });

    test("keeps what is typed, the focus and the place", async ({
      app,
      editor,
      page,
    }) => {
      await app.open({ profiles: [profile("Plan A", [BEI3])] });
      await editor.add();
      await editor.write("Fach", "LAB");
      await editor.pick("Wiederholung", REPEATS.G1);
      const note = editor.field("Notiz");
      await note.click();
      await note.pressSequentially("Laptop");
      await page.setViewportSize(to);
      await expect(note).toBeFocused();
      await page.keyboard.type(" und Heft");
      await expect.poll(() => isInSight(note)).toBe(true);
      await expect(note).toHaveValue("Laptop und Heft");
      await expect(editor.field("Fach")).toHaveValue("LAB");
      await editor.expectPicked("Wiederholung", REPEATS.G1);
    });

    test("keeps the field in sight before anything more is typed", async ({
      app,
      editor,
      page,
    }) => {
      await app.open({ profiles: [profile("Plan A", [BEI3])] });
      await editor.add();
      const note = editor.field("Notiz");
      await note.click();
      await page.setViewportSize(to);
      await expect.poll(() => isInSight(note)).toBe(true);
      await twoFrames(page);
      await expect(note).toBeInViewport({ ratio: 1 });
      await expect(note).toBeFocused();
    });

    test("keeps the place it was scrolled to", async ({
      app,
      editor,
      page,
    }) => {
      await app.open({ profiles: [DATES] });
      if (from === UPRIGHT)
        await page.getByRole("tab", { name: /^Mi/ }).click();
      await editor.edit(app.block("SEM"));
      // WebKit tells of it a while later, and nobody turns a device that fast.
      await editor.field("Notiz").evaluate(
        (one) =>
          new Promise((told) => {
            document.addEventListener("scroll", told, {
              capture: true,
              once: true,
            });
            one.scrollIntoView();
          }),
      );
      await twoFrames(page);
      const fields = editor.form.locator("input:not([type=checkbox])");
      const middle = await fields.evaluateAll((all) => {
        const away = all.map((one) => {
          const { top, bottom } = one.getBoundingClientRect();
          return Math.abs((top + bottom) / 2 - innerHeight / 2);
        });
        return away.indexOf(Math.min(...away));
      });
      expect(middle).toBeGreaterThan(1);
      await page.setViewportSize(to);
      await expect.poll(() => isInSight(fields.nth(middle))).toBe(true);
    });

    test("puts the focus into no field", async ({ app, editor, page }) => {
      await app.open({ profiles: [profile("Plan A", [BEI3])] });
      await editor.add();
      await editor.button("Vorlesung").focus();
      await editor.form.getByText("Art (mehrere möglich)").click();
      await expect(editor.form.locator("input:focus")).toHaveCount(0);
      await page.setViewportSize(to);
      await expect(editor.button("Zurück")).toBeVisible({
        visible: to === UPRIGHT,
      });
      await twoFrames(page);
      await expect(editor.form.locator("input:focus")).toHaveCount(0);
      expect(await hasFocusIn(editor.form)).toBe(true);
    });
  });

for (const viewport of [
  { width: 320, height: 568 },
  { width: 360, height: 740 },
  TURNED,
  { width: 834, height: 1194 },
])
  test.describe(`${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport });

    test("everything fits in the width, and the last field can be reached", async ({
      app,
      editor,
      page,
    }) => {
      await app.open({ profiles: [DATES] });
      if (viewport.width < 640)
        await page.getByRole("tab", { name: /^Mi/ }).click();
      await editor.edit(app.block("SEM"));
      await editor.press("Im Kalender wählen");
      await expect(
        editor.form.getByRole("grid", { name: "Oktober 2026" }),
      ).toBeVisible();
      const form = (await editor.form.boundingBox())!;
      const inputs = editor.form.locator("input:visible, button:visible");
      for (const one of await inputs.all()) {
        const box = (await one.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(form.x);
        expect(box.x + box.width).toBeLessThanOrEqual(form.x + form.width);
      }
      const last = editor.form.getByRole("checkbox");
      await last.scrollIntoViewIfNeeded();
      expect(await isInSight(last)).toBe(true);
      await last.click();
      await expect(editor.save).toBeInViewport({ ratio: 1 });
      await expect(editor.save).toBeEnabled();
    });

    test("no field is cut off, with room for its focus ring", async ({
      app,
      editor,
      page,
    }) => {
      await app.open({ profiles: [DATES] });
      if (viewport.width < 640)
        await page.getByRole("tab", { name: /^Mi/ }).click();
      await editor.edit(app.block("SEM"));
      const cut = await editor.form.locator("form").evaluate((form) => {
        const scroller = [form, form.closest("[data-popup-scroller]")!].find(
          (one) => getComputedStyle(one).overflowY === "auto",
        )!;
        const room = scroller.getBoundingClientRect();
        return [...form.querySelectorAll<HTMLElement>("input, button")].flatMap(
          (one, i) => {
            const { left, right, top, width } = one.getBoundingClientRect();
            if (width < 2) return [];
            const isFree =
              left - 3 >= room.left &&
              right + 3 <= room.left + scroller.clientWidth &&
              (i > 0 || top - 3 >= room.top);
            return isFree ? [] : [one.outerHTML];
          },
        );
      });
      expect(cut).toEqual([]);
    });

    test("the name of every repeat fits its field", async ({ app, editor }) => {
      await app.open({ profiles: [profile("Plan A", [BEI3])] });
      await editor.add();
      for (const name of [REPEATS.G, REPEATS.U, REPEATS.U1, REPEATS.SH2]) {
        await editor.pick("Wiederholung", name);
        const cut = await editor
          .field("Wiederholung")
          .evaluate(
            (field) =>
              [field, ...field.querySelectorAll("*")].filter(
                (one) =>
                  one instanceof HTMLElement &&
                  one.scrollWidth > one.clientWidth + 1 &&
                  getComputedStyle(one).display !== "inline",
              ).length,
          );
        expect(cut, name).toBe(0);
      }
    });
  });

test("an open list of the form stays open between compact and wide", async ({
  app,
  editor,
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 800 });
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await editor.add();
  await editor.field("Wiederholung").click();
  await expect(editor.options("Wiederholung").first()).toBeVisible();
  for (const width of [1300, 900]) {
    await page.setViewportSize({ width, height: 800 });
    await twoFrames(page);
    await expect(editor.options("Wiederholung").first()).toBeVisible();
  }
});

test.describe("details of a class on a screen that is turned", () => {
  const LATE = profile("Plan A", [
    timetable("Eigene", [
      subject("KURZ", { repeat: weekly("tuesday", "A", "17:30–18:00") }),
    ]),
  ]);

  test("stay whole and beside their block, where the hours scroll now", async ({
    app,
    page,
  }) => {
    await page.setViewportSize({ width: 834, height: 1194 });
    await app.open({ profiles: [LATE] });
    await app.block("KURZ").click();
    await expect(details(app)).toBeVisible();
    await page.setViewportSize({ width: 1000, height: 600 });
    await expect(app.block("KURZ")).toBeInViewport({ ratio: 1 });
    await expect(async () => {
      await expectInWindow(details(app));
      const [box, block] = [
        await resting(details(app)),
        await resting(app.block("KURZ")),
      ];
      const gaps = [
        box.x - (block.x + block.width),
        block.x - (box.x + box.width),
      ];
      expect(Math.max(...gaps)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...gaps)).toBeLessThan(24);
    }).toPass();
    const last = app.button("In der Gruppenwahl zeigen");
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 1 });
  });

  for (const [action, leave] of [
    ["Termin bearbeiten", "Abbrechen"],
    ["Termin bearbeiten", "Speichern"],
    ["Termin kopieren", "Abbrechen"],
  ] as const)
    test(`${action}, ${leave}: the focus goes to the panel over the grid`, async ({
      app,
      editor,
      page,
    }) => {
      await page.setViewportSize({ width: 1194, height: 834 });
      await app.open({ profiles: [profile("Plan A", [BEI3])] });
      await app.openPanel("Gruppen");
      await app.block("MA3 SU").click();
      await expect(details(app)).toBeVisible();
      await page.setViewportSize({ width: 834, height: 1194 });
      await expect(details(app)).toBeVisible();
      await app.button(action).click();
      await expect(details(app)).toHaveCount(0);
      if (leave === "Speichern") await editor.write("Raum", "WE.9");
      await app.button(leave, app.dialog.last()).click();
      await expect(page.getByRole("dialog", { name: /^Termin/ })).toHaveCount(
        0,
      );
      await expectFocusIn(panel(app));
    });
});
