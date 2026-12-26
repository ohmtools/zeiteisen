import { expect, WITHOUT_MOTION } from "./app";
import { subject } from "./data";
import { CLASS, plan, test } from "./notes";

test.use(WITHOUT_MOTION);

const PORTRAIT = { width: 744, height: 1024 };
const LANDSCAPE = { width: 1180, height: 744 };
const PHONE = { width: 390, height: 844 };
const PHONE_ON_ITS_SIDE = { width: 844, height: 390 };

for (const [name, from, to] of [
  ["a tablet", PORTRAIT, LANDSCAPE],
  ["a phone", PHONE, PHONE_ON_ITS_SIDE],
] as const)
  test.describe(`turning ${name}`, () => {
    test.use({ viewport: from });

    test("keeps the text, the caret and what is marked", async ({
      notes,
      page,
    }) => {
      await notes.open("eins zwei drei");
      await notes.write(" vier");
      await notes.mark(5, 9);
      await page.setViewportSize(to);
      await expect(notes.text).toBeFocused();
      await notes.expectMarked(5, 9);
      await page.setViewportSize(from);
      await expect(notes.text).toBeFocused();
      await notes.expectMarked(5, 9);
      await page.keyboard.insertText("X");
      await notes.expectStored("eins X drei vier");
    });

    test("keeps the fields of a link and the picks of a class", async ({
      app,
      notes,
      page,
    }) => {
      await notes.open();
      await notes.insert("Link");
      await notes.field("Text").fill("Plan");
      await notes.field("Adresse").fill("example.org");
      await page.setViewportSize(to);
      await expect(notes.field("Text")).toHaveValue("Plan");
      await app.press(notes.insertIn(notes.link));
      await notes.expectStored("[Plan](https://example.org/) ");

      await notes.insert("Termin");
      await notes.search.fill("ma3 2.1");
      await app.press(notes.row("MA3 Ue"));
      await page.setViewportSize(from);
      await expect(notes.search).toHaveValue("ma3 2.1");
      await expect(notes.picker).toContainText("1 Termin gewählt");
      await app.press(notes.insertIn(notes.picker));
      await notes.expectStored(`[Plan](https://example.org/) ${CLASS} `);
    });
  });

test.describe("a panel over the grid", () => {
  test.use({ viewport: PORTRAIT });

  test("Escape leaves the text first and closes the panel then", async ({
    notes,
    page,
  }) => {
    await notes.open("eins");
    await notes.write();
    await page.keyboard.press("Escape");
    await notes.isRead();
    await page.keyboard.press("Escape");
    await expect(notes.text).toHaveCount(0);
  });
});

test.describe("on every width", () => {
  for (const width of [360, 390, 600, 744, 1024, 1440])
    test.describe(`${width}`, () => {
      test.use({ viewport: { width, height: 844 } });

      test("no line moves when writing begins, and nothing is wider than the panel", async ({
        notes,
        page,
      }) => {
        const words = "Ein langer Satz, der über mehrere Zeilen geht. ";
        await notes.open(
          `# Titel\n${words.repeat(6)}\n${"ohneTrennung".repeat(12)}\nEnde`,
        );
        const size = () =>
          notes.text.evaluate(({ scrollHeight, scrollWidth, clientWidth }) => ({
            scrollHeight,
            tooWide: scrollWidth > clientWidth,
          }));
        const read = { ...(await size()), box: await notes.text.boundingBox() };
        expect(read.tooWide).toBe(false);
        await notes.write();
        await expect(notes.text).toHaveJSProperty("tagName", "TEXTAREA");
        const written = {
          ...(await size()),
          box: await notes.text.boundingBox(),
        };
        expect(written.tooWide).toBe(false);
        expect(written.box).toEqual(read.box);
        expect(Math.abs(written.scrollHeight - read.scrollHeight)).toBeLessThan(
          2,
        );
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
      });

      test("the choice of a class fits the window", async ({
        app,
        notes,
        page,
      }) => {
        await notes.open("", { profiles: [plan()] });
        await notes.insert("Termin");
        await expect(notes.insertIn(notes.picker)).toBeInViewport({ ratio: 1 });
        await app.press(notes.dates(0));
        await expect(notes.insertIn(notes.picker)).toBeInViewport({ ratio: 1 });
        const { x, width } = (await notes.picker.boundingBox())!;
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x + width).toBeLessThanOrEqual(page.viewportSize()!.width);
      });
    });
});

test.describe("a phone on its side", () => {
  test.use({ viewport: PHONE_ON_ITS_SIDE });

  test("has room for three classes to choose from", async ({ notes }) => {
    const names = ["ELK", "MCT", "REG", "SDS"];
    await notes.open("", {
      profiles: [plan(names.map((name) => subject(name, {})))],
    });
    await notes.insert("Termin");
    for (const name of names.slice(0, 3))
      await expect(notes.row(name)).toBeInViewport({ ratio: 1 });
  });
});

test.describe("a window that gets lower", () => {
  test.use({ viewport: { width: 1180, height: 900 } });

  test("keeps the line of the caret in sight", async ({ notes, page }) => {
    await notes.open(
      Array.from({ length: 24 }, (_, i) => `Zeile ${i}`).join("\n"),
    );
    await notes.write("!");
    const atEnd = () =>
      notes.text.evaluate(
        ({ scrollTop, clientHeight, scrollHeight }) =>
          scrollHeight - scrollTop - clientHeight,
      );
    await page.setViewportSize({ width: 1180, height: 480 });
    await expect.poll(atEnd).toBeLessThan(30);
  });
});

test.describe("the details of a class open beside the notes", () => {
  test.use({ viewport: { width: 1180, height: 820 } });

  test("stay above them in a sheet, and the caret stays in the text", async ({
    app,
    notes,
    page,
  }) => {
    await notes.open("eins zwei");
    await notes.write();
    await notes.mark(4);
    await app.block("PHY SU").click();
    const details = page.getByRole("dialog", { name: "Termin", exact: true });
    await expect(details).toBeVisible();
    await page.setViewportSize({ width: 820, height: 1180 });
    await expect(
      page.getByRole("dialog", { name: "Notizen", exact: true }),
    ).toBeVisible();
    // Fails if anything lies over it.
    await app.button("Termin bearbeiten", details).click({ trial: true });
    await expect(notes.text).toBeFocused();
    await notes.expectMarked(4);
    await page.keyboard.press("Escape");
    await expect(details).toHaveCount(0);
    await expect(notes.text).toBeFocused();
    await notes.isWritten();
    await page.keyboard.press("Escape");
    await notes.isRead();
    await page.keyboard.press("Escape");
    await expect(notes.text).toHaveCount(0);
  });
});
