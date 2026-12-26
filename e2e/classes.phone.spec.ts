import { expect, test as base, WITHOUT_MOTION } from "./app";
import { Editor, PROBLEMS } from "./classes";
import { BEI3, profile } from "./data";

const test = base.extend<{ editor: Editor }>({
  editor: async ({ app }, provide) => provide(new Editor(app)),
});
test.use(WITHOUT_MOTION);

test("the form is a page of its own, and brings up no keyboard", async ({
  app,
  editor,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await editor.add();
  const { width, height } = app.page.viewportSize()!;
  await expect
    .poll(() => editor.form.boundingBox())
    .toEqual({
      x: 0,
      y: 0,
      width,
      height,
    });
  await expect(editor.form.locator("input:focus")).toHaveCount(0);

  const [save, cancel] = await Promise.all(
    [editor.save, editor.button("Abbrechen")].map(
      async (button) => (await button.boundingBox())!,
    ),
  );
  expect(save.y).toBeLessThan(cancel.y);
  expect(save.width).toBe(cancel.width);
  expect(save.height).toBeGreaterThanOrEqual(40);

  await editor.press("Zurück");
  await editor.expectClosed();
  await expect(
    app.page.getByRole("heading", { name: "Gruppen" }),
  ).toBeVisible();
});

test("its fields are written in 16px, or iOS zooms in", async ({
  app,
  editor,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await editor.add();
  for (const name of ["Fach", "Gruppe", "Beginn", "Raum", "Notiz"])
    await expect(editor.field(name)).toHaveCSS("font-size", "16px");
});

test("the fields of a row stand below each other, start and end side by side", async ({
  app,
  editor,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await editor.add();
  const box = async (name: string) => (await editor.field(name).boundingBox())!;
  expect((await box("Tag")).y).toBeGreaterThan((await box("Wiederholung")).y);
  expect((await box("Lehrperson")).y).toBeGreaterThan((await box("Raum")).y);
  const [start, end] = [await box("Beginn"), await box("Ende")];
  expect(end.y).toBe(start.y);
  expect(end.x).toBeGreaterThanOrEqual(start.x + start.width);
  await editor.press("Hinzufügen");
  await expect(editor.form.getByText(PROBLEMS.name)).toBeVisible();
});

test("Esc leaves the page of the form, and the panel stays", async ({
  app,
  editor,
  page,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await editor.add();
  await page.keyboard.press("Escape");
  await editor.expectClosed();
  await expect(page.getByRole("heading", { name: "Gruppen" })).toBeVisible();
});
