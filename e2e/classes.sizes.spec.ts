import { expect, test as base, WITHOUT_MOTION } from "./app";
import { Editor, isInSight, REPEATS } from "./classes";
import { BEI3, dated, profile, subject, timetable } from "./data";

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
  });
