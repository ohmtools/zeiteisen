import { expect, test as base, WITHOUT_MOTION } from "./app";
import { Editor, PROBLEMS, storedClasses } from "./classes";
import { BEI3, CATALOG, profile, timetable } from "./data";
import { resting } from "./grid";

const test = base.extend<{ editor: Editor }>({
  editor: async ({ app }, provide) => provide(new Editor(app)),
});
test.use(WITHOUT_MOTION);

test("a class is written without a mouse", async ({ app, editor, page }) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await app.openPanel("Gruppen");
  const add = app.button("Fach hinzufügen");
  await add.press("Enter");
  await expect(editor.field("Fach")).toBeFocused();
  await expect(editor.suggestions).toHaveCount(0);
  await page.keyboard.type("ph");
  await expect(editor.suggestions).toHaveText(["PHY"]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(editor.field("Fach")).toHaveValue("PHY");
  await expect(editor.suggestions).toHaveCount(0);
  await expect(editor.form.getByText(PROBLEMS.time)).toHaveCount(0);

  await editor.field("Raum").focus();
  await page.keyboard.type("Q");
  await page.keyboard.press("Enter");
  await expect(editor.form.getByText(PROBLEMS.time)).toBeVisible();
  await expect(editor.field("Beginn")).toBeFocused();
  await editor.field("Beginn").fill("08:00");
  await editor.field("Notiz").press("Enter");
  await editor.expectClosed();
  await expect(add).toBeFocused();
  await expect
    .poll(async () => (await storedClasses(app)).at(-1)?.name)
    .toBe("PHY");
});

test("Enter saves nothing while nothing is different", async ({
  app,
  editor,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await editor.edit(app.block("PHY SU"));
  await editor.field("Notiz").press("Enter");
  await expect(editor.form).toBeVisible();
  await expect(editor.save).toBeDisabled();
});

test("Esc closes the suggestions first, then the form, and never empties the field", async ({
  app,
  editor,
  page,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await editor.add();
  await editor.field("Fach").pressSequentially("M");
  await expect(editor.suggestions.first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(editor.suggestions).toHaveCount(0);
  await expect(editor.form).toBeVisible();
  await expect(editor.field("Fach")).toHaveValue("M");
  await expect(editor.field("Fach")).toBeFocused();
  await page.keyboard.press("Escape");
  await editor.expectClosed();
  expect(await storedClasses(app)).toEqual(BEI3.subjects.subjects);
});

test("a class is edited from the open category, and the focus returns there", async ({
  app,
  editor,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await app.openPanel("Gruppen");
  await app.button("Termine ohne Gruppe öffnen").click();
  await app.button("PHY SU").last().click();
  const edit = app.page.getByRole("button", { name: /^PHY.* bearbeiten$/ });
  await edit.click();
  await expect(editor.field("Fach")).toHaveValue("PHY");
  await expect(editor.field("Fach")).toBeFocused();
  await editor.press("Abbrechen");
  await editor.expectClosed();
  await expect(edit).toBeFocused();
});

test("the form lies in the middle, as high as the window at most", async ({
  app,
  editor,
  page,
}) => {
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await editor.add();
  const box = await resting(editor.form);
  expect(box.width).toBe(448);
  expect(box.x + box.width / 2).toBeCloseTo(720, 0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(900);
  const [repeat, day, start, end] = await Promise.all(
    ["Wiederholung", "Tag", "Beginn", "Ende"].map(
      async (name) => (await editor.field(name).boundingBox())!,
    ),
  );
  expect(day.y).toBe(repeat.y);
  expect(day.width).toBe(112);
  expect(end.y).toBe(start.y);
  expect(end.width).toBe(start.width);
  await page.mouse.click(20, 450);
  await editor.expectClosed();
});

test.describe("the question before a class goes into a catalog timetable", () => {
  test.use({ catalog: CATALOG });

  test("gives the focus back to the button", async ({ app, editor }) => {
    await app.open({
      profiles: [
        profile("Plan A", [
          timetable("BEI3", BEI3.subjects.subjects, {
            origin: { kind: "catalog", path: "EI/BEI3.timetable" },
          }),
        ]),
      ],
    });
    await editor.openAdd();
    await expect(editor.asks("Fach zu BEI3 hinzufügen?")).toBeVisible();
    await app.page.keyboard.press("Escape");
    await expect(app.dialog).toHaveCount(0);
    await expect(app.button("Fach hinzufügen")).toBeFocused();
  });
});
