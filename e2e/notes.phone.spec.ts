import { expect, WITHOUT_MOTION } from "./app";
import { CLASS, plan, test } from "./notes";

test.use(WITHOUT_MOTION);

test("the insert bar lies below the text", async ({ notes }) => {
  await notes.open("eins");
  const text = (await notes.text.boundingBox())!;
  const bar = (await notes.bar.boundingBox())!;
  expect(bar.y).toBeGreaterThanOrEqual(text.y + text.height - 1);
  await expect(notes.bar).toBeInViewport({ ratio: 1 });
});

test("the bar's buttons are large enough for a finger", async ({ notes }) => {
  await notes.open();
  for (const button of await notes.bar.getByRole("button").all()) {
    const { width, height } = (await button.boundingBox())!;
    expect(width).toBeGreaterThanOrEqual(44);
    expect(height).toBeGreaterThanOrEqual(44);
  }
});

test("choosing a class or a link opens no keyboard by itself", async ({
  notes,
  page,
}) => {
  await notes.open();
  await notes.write("Blatt ");
  await notes.insert("Termin");
  await expect(notes.picker).toBeVisible();
  await expect(page.locator("input:focus, textarea:focus")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(notes.picker).toHaveCount(0);
  await expect(notes.text).toBeFocused();
  await notes.insert("Link");
  await expect(notes.link).toBeVisible();
  await expect(page.locator("input:focus, textarea:focus")).toHaveCount(0);
});

test("a pressed class closes the notes and shows its day", async ({
  app,
  notes,
}) => {
  await notes.open(CLASS);
  await app.press(notes.chip("MA3 Ue Di 27.10."));
  await expect(notes.text).toHaveCount(0);
  await expect(app.tab(/^Di/)).toHaveAttribute("aria-selected", "true");
  await expect(app.block("MA3 Ue · 2.1")).toBeInViewport();
  await expect(app.button(/KW 44/)).toBeVisible();
});

test("the bar stays above the screen's keyboard", async ({ notes, page }) => {
  await notes.open("eins");
  await notes.write();
  const height = page.viewportSize()!.height;
  await page.evaluate((visible) => {
    const viewport = window.visualViewport!;
    Object.defineProperty(viewport, "height", {
      get: () => visible,
      configurable: true,
    });
    viewport.dispatchEvent(new Event("resize"));
  }, height - 300);
  const below = async () => {
    const bar = (await notes.bar.boundingBox())!;
    return bar.y + bar.height;
  };
  await expect.poll(below).toBeLessThanOrEqual(height - 300);
  await expect.poll(below).toBeGreaterThan(height - 340);
});

test("the notes come and go with the button for going back", async ({
  app,
  notes,
}) => {
  await app.open({ profiles: [plan()], notes: "eins" });
  await expect(notes.text).toHaveCount(0);
  await app.openPanel("Notizen");
  await app.backToGrid();
  await expect(notes.text).toHaveCount(0);
  await expect(app.block("PHY SU")).toBeVisible();
});
