import { expect, m, test } from "./app";
import { BEI3, profile } from "./data";

test("notes are kept, and their tasks can be ticked", async ({ app, page }) => {
  const task = (text: string) => page.getByRole("checkbox", { name: m.notes_task({ text }) });
  await app.open({ profiles: [profile("Plan A", [BEI3])] });
  await app.openPanel(m.notes_title());
  await app.notes.click();
  await app.notes.pressSequentially("Bis Freitag");
  await app.button(m.notes_insert_task()).click();
  await app.notes.pressSequentially("Blatt 3");
  await app.button(m.notes_insert_task()).click();
  await app.notes.pressSequentially("Blatt 4");
  await expect(app.notes).toHaveValue("Bis Freitag\n- [ ] Blatt 3\n- [ ] Blatt 4");

  await app.notes.press("Escape");
  await task("Blatt 3").click();
  await expect(task("Blatt 3")).toBeChecked();

  await page.reload();
  await app.openPanel(m.notes_title());
  await expect(page.getByText("Bis Freitag")).toBeVisible();
  await expect(task("Blatt 3")).toBeChecked();
  await expect(task("Blatt 4")).not.toBeChecked();
});
