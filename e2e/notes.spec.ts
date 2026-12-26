import { expect, WITHOUT_MOTION } from "./app";
import { CLASS, CONTROL, otherTab, plan, test, type Notes } from "./notes";

test.use(WITHOUT_MOTION);

/** The place of a word in the view, for a press on it */
const placeOf = async (notes: Notes, word: string) => {
  const box = await notes.text.evaluate((view, word) => {
    const walker = document.createTreeWalker(view, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const at = walker.currentNode.textContent!.indexOf(word);
      if (at < 0) continue;
      const range = document.createRange();
      range.setStart(walker.currentNode, at);
      range.setEnd(walker.currentNode, at + word.length);
      const { left, right, top, bottom } = range.getBoundingClientRect();
      return { left, right, y: (top + bottom) / 2 };
    }
    throw new Error(`no ${word}`);
  }, word);
  return box;
};

const pressAt = (notes: Notes, x: number, y: number) =>
  notes.app.phone
    ? notes.app.page.touchscreen.tap(x, y)
    : notes.app.page.mouse.click(x, y);

test("what is written is stored at every key and read after leaving the text", async ({
  notes,
  page,
}) => {
  await notes.open();
  await notes.write("- [ ] Blatt");
  await notes.expectStored("- [ ] Blatt");
  await notes.text.press("Enter");
  await notes.text.pressSequentially("mehr");
  await notes.read();
  await expect(notes.task("Blatt")).toBeVisible();
  await page.reload();
  await notes.app.openPanel("Notizen");
  await notes.isRead();
  await expect(notes.task("Blatt")).toBeVisible();
});

test("a press on a task ticks it, and the text stays in its view", async ({
  app,
  notes,
}) => {
  await notes.open("- [ ] a\n- [x] b");
  await app.press(notes.task("a"));
  await expect(notes.task("a")).toBeChecked();
  await notes.expectStored("- [x] a\n- [x] b");
  await notes.isRead();
});

test.describe("a press in the view puts the caret", () => {
  test("into the word that was pressed", async ({ notes }) => {
    await notes.open("eins zwei\ndrei vier");
    const { left, y } = await placeOf(notes, "vier");
    await pressAt(notes, left + 1, y);
    await expect(notes.text).toBeFocused();
    await notes.expectMarked("eins zwei\ndrei ".length);
  });

  test("to the end of a line that ends before", async ({ notes }) => {
    await notes.open("eins\nzwei drei vier");
    const { right, y } = await placeOf(notes, "eins");
    await pressAt(notes, right + 60, y);
    await notes.expectMarked("eins".length);
  });

  test("behind a class at the end of a line, not into it", async ({
    notes,
  }) => {
    await notes.open(`a ${CLASS}\nEnde`);
    const chip = (await notes.chip("MA3 Ue Di 27.10.").boundingBox())!;
    await pressAt(notes, chip.x + chip.width + 40, chip.y + chip.height / 2);
    await notes.expectMarked(`a ${CLASS}`.length);
  });

  test("to the end of the notes below them", async ({ notes }) => {
    await notes.open("eins\nzwei");
    await notes.write();
    await notes.expectMarked(9);
  });
});

test.describe("the insert bar", () => {
  test("begins a task or heading below the caret's line and leaves the caret in it", async ({
    notes,
  }) => {
    await notes.open();
    await notes.write("eins\nzwei");
    await notes.mark(2);
    await notes.insert("Aufgabe");
    await expect(notes.text).toBeFocused();
    await notes.expectStored("eins\n- [ ] \nzwei");
    await notes.expectMarked("eins\n- [ ] ".length);
    await notes.text.pressSequentially("a");
    await notes.insert("Überschrift");
    await notes.text.pressSequentially("b");
    await notes.expectStored("eins\n- [ ] a\n# b\nzwei");
  });

  test("writes at the end of the notes when nothing is being written", async ({
    notes,
  }) => {
    await notes.open("eins");
    await notes.insert("Aufgabe");
    await expect(notes.text).toBeFocused();
    await notes.text.pressSequentially("zwei");
    await expect(notes.text).toHaveValue(/^eins\n- \[ \] zwei$/);
  });

  test("an insert is undone by the browser's own keys, like what was typed", async ({
    notes,
    page,
  }) => {
    await notes.open();
    await notes.write("Blatt");
    await notes.insert("Aufgabe");
    await notes.expectStored("Blatt\n- [ ] ");
    await page.keyboard.press(`${CONTROL}+z`);
    await notes.expectStored("Blatt");
    await page.keyboard.press(`${CONTROL}+Shift+z`);
    await notes.expectStored("Blatt\n- [ ] ");
    await page.keyboard.press(`${CONTROL}+z`);
    await page.keyboard.press(`${CONTROL}+z`);
    await expect(notes.text).not.toHaveValue(/Blatt$/);
  });
});

test.describe("a web link", () => {
  test("shows the marked words and leads to the address", async ({
    app,
    notes,
  }) => {
    await notes.open();
    await notes.write("siehe Plan, bitte");
    await notes.mark(6, 10);
    await notes.insert("Link");
    await expect(notes.field("Text")).toHaveValue("Plan");
    await notes.field("Adresse").fill("example.org/plan");
    await app.press(notes.insertIn(notes.link));
    await expect(notes.link).toHaveCount(0);
    await expect(notes.text).toBeFocused();
    await notes.expectStored("siehe [Plan](https://example.org/plan), bitte");
  });

  test("closing the fields gives the marked words back", async ({
    notes,
    page,
  }) => {
    await notes.open();
    await notes.write("siehe Plan, bitte");
    await notes.mark(6, 10);
    await notes.insert("Link");
    await expect(notes.link).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(notes.link).toHaveCount(0);
    await expect(notes.text).toBeFocused();
    await notes.expectMarked(6, 10);
    await notes.expectStored("siehe Plan, bitte");
  });

  test("an address that is none is refused and says why", async ({
    app,
    notes,
  }) => {
    await notes.open();
    await notes.insert("Link");
    const address = notes.field("Adresse");
    const reason = "Nur Webadressen (http oder https).";
    await address.fill("javascript:alert(1)");
    await expect(notes.link.getByText(reason)).toHaveCount(0);
    await address.press("Enter");
    await expect(notes.link.getByRole("alert")).toHaveText(reason);
    await expect(address).toHaveAccessibleDescription(reason);
    await expect(notes.insertIn(notes.link)).toBeDisabled();
    await address.fill("https://example.org");
    await expect(notes.link.getByRole("alert")).toHaveCount(0);
    await app.press(notes.insertIn(notes.link));
    await notes.expectStored("https://example.org/ ");
  });

  test("undoing in a field leaves the notes behind it alone", async ({
    notes,
    page,
  }) => {
    await notes.open();
    await notes.write("Blatt");
    await notes.insert("Link");
    await notes.field("Adresse").pressSequentially("a");
    for (let i = 0; i < 4; i++) await page.keyboard.press(`${CONTROL}+z`);
    await notes.expectStored("Blatt");
  });
});

test.describe("an @", () => {
  test("opens the choice of a class, which takes its place", async ({
    app,
    notes,
  }) => {
    await notes.open();
    await notes.write("Blatt 3 @");
    await expect(notes.picker).toBeVisible();
    await notes.search.fill("ma3 2.1");
    await app.press(notes.row("MA3 Ue"));
    await app.press(notes.insertIn(notes.picker));
    await expect(notes.text).toBeFocused();
    await notes.text.pressSequentially("bis morgen");
    await notes.expectStored(`Blatt 3 ${CLASS} bis morgen`);
  });

  test("stays in the text when nothing is chosen", async ({ notes, page }) => {
    await notes.open();
    await notes.write("um 8 @");
    await expect(notes.picker).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(notes.picker).toHaveCount(0);
    await expect(notes.text).toBeFocused();
    await notes.text.pressSequentially(" Mensa");
    await notes.expectStored("um 8 @ Mensa");
  });

  test("in a word, such as an address, opens nothing", async ({ notes }) => {
    await notes.open();
    await notes.write("mail@example.org");
    await expect(notes.picker).toHaveCount(0);
    await notes.expectStored("mail@example.org");
  });

  test("that an undo brings back opens nothing", async ({ notes, page }) => {
    await notes.open();
    await notes.write("a @");
    await expect(notes.picker).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(notes.text).toBeFocused();
    await page.keyboard.press("Backspace");
    await notes.expectStored("a ");
    await page.keyboard.press(`${CONTROL}+z`);
    await notes.expectStored("a @");
    await expect(notes.picker).toHaveCount(0);
  });
});

test.describe("another tab", () => {
  test("shows here what it writes, and the caret stays at its words", async ({
    notes,
    page,
  }) => {
    await notes.open("eins\nzwei");
    const other = await otherTab(page);
    await other.write("null\neins\nzwei");
    await expect(notes.text).toContainText("null");
    await notes.write();
    await notes.mark(7);
    await other.write("eins\nzwei");
    await expect(notes.text).toHaveValue("eins\nzwei");
    await notes.expectMarked(2);
    await notes.text.pressSequentially("X");
    await notes.expectStored("eiXns\nzwei");
  });

  test("moves the place of an open choice along with the text", async ({
    app,
    notes,
    page,
  }) => {
    await notes.open();
    await notes.write("Blatt @");
    await expect(notes.picker).toBeVisible();
    const other = await otherTab(page);
    await other.write("oben\nBlatt @");
    await notes.expectStored("oben\nBlatt @");
    await notes.search.fill("ma3 2.1");
    await app.press(notes.row("MA3 Ue"));
    await app.press(notes.insertIn(notes.picker));
    await notes.expectStored(`oben\nBlatt ${CLASS} `);
  });
});

test.describe("a class and its notes", () => {
  test("a line of the details leads to the line in the notes", async ({
    app,
    notes,
  }) => {
    const text = `${"Zeile\n".repeat(80)}- [ ] Blatt @[2026-10-20 10:00 MA3 Ue 2.1]\n${"Zeile\n".repeat(80)}`;
    await app.open({ profiles: [plan()], notes: text });
    await app.showDay("Di");
    await app.press(app.block("MA3 Ue · 2.1"));
    await app.press(app.button(/^Blatt.*Zur Notiz$/));
    await notes.isRead();
    await expect(notes.task("Blatt MA3 Ue 2.1")).toBeInViewport();
    await expect(app.dialog).toHaveCount(0);
    await notes.expectStored(text);
  });

  test("a mention begins a task at the end and goes on writing there", async ({
    app,
    notes,
  }) => {
    await app.open({ profiles: [plan()] });
    await app.showDay("Di");
    await app.press(app.block("MA3 Ue · 2.1"));
    await app.press(app.button("In den Notizen erwähnen"));
    await expect(notes.text).toBeFocused();
    const start = "- [ ] @[2026-10-20 10:00 MA3 Ue 2.1] ";
    await notes.expectMarked(start.length);
    await notes.text.pressSequentially("Blatt 3");
    await notes.expectStored(`${start}Blatt 3`);
  });
});
