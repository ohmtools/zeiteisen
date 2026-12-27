import { expect, WITHOUT_MOTION } from "./app";
import { SUBJECTS } from "./data";
import {
  CLASS,
  CONTROL,
  later,
  placeOf,
  plan,
  type Notes,
  test,
} from "./notes";

test.use(WITHOUT_MOTION);

test("on a wide window the notes are open from the start, and stay closed for this visit once closed", async ({
  app,
  notes,
}) => {
  await app.open({ profiles: [plan()], notes: "eins" });
  await expect(notes.text).toBeVisible();
  await notes.isRead();
  await app.button("Notizen").click();
  await expect(notes.text).toHaveCount(0);
  await app.tab("Allgemein").click();
  await expect(notes.text).toHaveCount(0);
});

test.describe("the key N", () => {
  test("opens the notes with the caret at their end; closing gives the focus to the grid", async ({
    app,
    notes,
    page,
  }) => {
    await notes.open("eins\nzwei");
    await app.button("Notizen").click();
    await expect(notes.text).toHaveCount(0);
    await page.keyboard.press("n");
    await expect(notes.text).toBeFocused();
    await notes.expectMarked(9);
    await notes.expectStored("eins\nzwei");
    await page.keyboard.press("Escape");
    await notes.isRead();
    await expect(app.grid.locator("*:focus")).toHaveCount(1);
  });

  test("is a letter in a field, and nothing with Alt", async ({
    notes,
    page,
  }) => {
    await notes.open("a");
    await notes.goToEnd();
    await page.keyboard.press("n");
    await notes.expectStored("an");
    await notes.read();
    await page.keyboard.press("Alt+n");
    await notes.isRead();
  });

  test("does nothing while the details of a class are open", async ({
    app,
    notes,
    page,
  }) => {
    await notes.open("a");
    await app.block("PHY SU").click();
    await expect(app.dialog).toBeVisible();
    await page.keyboard.press("n");
    await expect(app.dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(app.dialog).toHaveCount(0);
    await notes.isRead();
  });
});

test("Tab goes into the text and back to the bar", async ({ notes, page }) => {
  await notes.open("eins");
  await notes.goToEnd();
  await page.keyboard.press("Shift+Tab");
  await expect(notes.bar.locator("*:focus")).toHaveCount(1);
  await notes.isRead();
  await page.keyboard.press("Tab");
  await expect(notes.text).toBeFocused();
  await notes.expectMarked(4);
});

test("letters typed at once behind an @ go into the search for a class, also the first time", async ({
  notes,
  page,
}) => {
  await notes.open();
  await notes.write();
  await page.waitForLoadState("networkidle");
  await page.keyboard.type("@PHY");
  await expect(notes.search).toBeFocused();
  await expect(notes.search).toHaveValue("PHY");
});

test("letters typed behind an @ before the search has loaded stay in the notes", async ({
  notes,
  page,
}) => {
  let answer = () => {};
  const asked = new Promise<void>((resolve) => (answer = resolve));
  await page.route("**/assets/popups-*", async (route) => {
    await asked;
    await route.continue();
  });
  await notes.open();
  await notes.write();
  await page.keyboard.type("@PHY", { delay: 20 });
  answer();
  await expect(notes.search).toBeFocused();
  await expect(notes.search).toHaveValue("");
  await page.keyboard.press("Escape");
  await expect(notes.text).toHaveValue("@PHY");
});

for (const [how, callOff] of Object.entries({
  "Escape was pressed": async ({ page }: Notes["app"]) =>
    page.keyboard.press("Escape"),
  "another place was pressed": async ({ page }: Notes["app"]) =>
    page.getByRole("heading", { name: "Notizen", exact: true }).click(),
}))
  test(`the search behind an @ does not open any more once ${how} while it loaded`, async ({
    app,
    notes,
    page,
  }) => {
    let answer = () => {};
    const asked = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/assets/popups-*", async (route) => {
      await asked;
      await route.continue();
    });
    await notes.open();
    await notes.write("bis 10 @");
    await callOff(app);
    const came = page.waitForEvent("requestfinished", (request) =>
      request.url().includes("/assets/popups-"),
    );
    answer();
    await came;
    await page.evaluate(() => new Promise((done) => setTimeout(done, 300)));
    await expect(notes.picker).toHaveCount(0);
    await expect(app.button("Termin", notes.bar)).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

test("closing the fields of a link gives the caret back its place", async ({
  notes,
  page,
}) => {
  await notes.open("eins\nzwei");
  await notes.goToEnd();
  await notes.mark(2);
  await notes.insert("Link");
  await page.keyboard.press("Escape");
  await expect(notes.text).toBeFocused();
  await notes.expectMarked(2);
});

test("text can be marked in the view without writing", async ({
  notes,
  page,
}) => {
  await notes.open("eins zwei drei");
  const box = (await notes.text.boundingBox())!;
  await page.mouse.move(box.x + 14, box.y + 18);
  await page.mouse.down();
  await page.mouse.move(box.x + 70, box.y + 18, { steps: 4 });
  await page.mouse.up();
  expect(
    await page.evaluate(() => String(getSelection()).length),
  ).toBeGreaterThan(2);
  await notes.isRead();
});

test.describe("text copied out of the view", () => {
  const TEXT = [
    "eins zwei",
    "",
    "# Kopf",
    `vor ${CLASS} nach @[MA3 SU]`,
    "- [ ] tun, [Plan](https://example.org/plan)",
    "",
    "Ende",
  ];
  const SHOWN = [
    "eins zwei",
    "",
    "Kopf",
    "vor MA3 Ue 2.1, Di 27.10. 10:00 nach MA3 SU",
    "tun, Plan",
    "",
    "Ende",
  ];

  test("says every line and class that was marked", async ({ notes, page }) => {
    await notes.open(TEXT.join("\n"));
    await notes.text.evaluate((view) =>
      getSelection()!.selectAllChildren(view),
    );
    await page.keyboard.press(`${CONTROL}+c`);
    await notes.goToEnd();
    await page.keyboard.press("Enter");
    await page.keyboard.press(`${CONTROL}+v`);
    await notes.expectStored([...TEXT, ...SHOWN].join("\n"));
  });

  test("holds no more of a line than was marked with the mouse", async ({
    notes,
    page,
  }) => {
    await notes.open(TEXT.join("\n"));
    const from = await placeOf(notes, "zwei");
    const to = await placeOf(notes, "nach");
    await page.mouse.move(from.left + 1, from.y);
    await page.mouse.down();
    await page.mouse.move(to.right, to.y, { steps: 5 });
    await page.mouse.up();
    await page.keyboard.press(`${CONTROL}+c`);
    await notes.write("\n");
    await page.keyboard.press(`${CONTROL}+v`);
    await notes.expectStored(
      [
        ...TEXT,
        "zwei",
        "",
        "Kopf",
        "vor MA3 Ue 2.1, Di 27.10. 10:00 nach",
      ].join("\n"),
    );
  });
});

test("Ctrl+C while nothing is marked in the view leaves the clipboard as it was", async ({
  notes,
  page,
}) => {
  await notes.open("- [ ] eins\nzwei");
  await notes.write();
  await notes.mark(11, 15);
  await page.keyboard.press(`${CONTROL}+c`);
  await notes.read();
  await notes.task("eins").click();
  await page.keyboard.press(`${CONTROL}+c`);
  await notes.goToEnd();
  await page.keyboard.press(`${CONTROL}+v`);
  await notes.expectStored("- [x] eins\nzweizwei");
});

test("a web link opens beside the app and does not begin to write", async ({
  context,
  notes,
}) => {
  await context.route("https://example.org/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "Plan" }),
  );
  await notes.open("[Plan](https://example.org/plan)");
  const [opened] = await Promise.all([
    context.waitForEvent("page"),
    notes.text.getByRole("link", { name: "Plan" }).click(),
  ]);
  await expect(opened).toHaveURL("https://example.org/plan");
  await notes.isRead();
});

test("the view stays where it was scrolled when writing begins and ends", async ({
  notes,
  page,
}) => {
  await notes.open(
    Array.from({ length: 200 }, (_, i) => `Zeile ${i}`).join("\n"),
  );
  const box = (await notes.text.boundingBox())!;
  await page.mouse.move(box.x + 50, box.y + 100);
  await page.mouse.wheel(0, 1000);
  const scrolled = () => notes.text.evaluate((text) => text.scrollTop);
  await expect.poll(scrolled).toBeGreaterThan(900);
  await expect
    .poll(async () => {
      const top = await scrolled();
      await page.waitForTimeout(100);
      return (await scrolled()) === top;
    })
    .toBe(true);
  const before = await scrolled();
  await page.mouse.click(box.x + 150, box.y + 100);
  await expect(notes.text).toBeFocused();
  expect(Math.abs((await scrolled()) - before)).toBeLessThan(3);
  await notes.read();
  expect(Math.abs((await scrolled()) - before)).toBeLessThan(3);
});

test.describe("after an answer to a link that leads nowhere", () => {
  test("the focus is at the link", async ({ app, notes, page }) => {
    await notes.open(`Blatt ${CLASS}`, { profiles: [plan(later())] });
    await notes.chip("MA3 Ue 2.1 Di 27.10.").click();
    await app.button(/10:15$/, page.getByRole("dialog")).click();
    await expect(notes.chip("MA3 Ue Di 27.10.")).toBeFocused();
  });

  test("Escape closes the question and gives the focus back", async ({
    notes,
    page,
  }) => {
    await notes.open(`Blatt ${CLASS}`, { profiles: [plan(later())] });
    await notes.chip("MA3 Ue 2.1 Di 27.10.").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await notes.isRead();
    await notes.expectStored(`Blatt ${CLASS}`);
  });
});

test("beside the notes the grid shows the pressed class and the notes stay", async ({
  app,
  notes,
}) => {
  await notes.open(CLASS, { profiles: [plan(SUBJECTS)] });
  await notes.chip("MA3 Ue Di 27.10.").click();
  await expect(app.button(/KW 44/)).toBeVisible();
  await expect(app.block("MA3 Ue · 2.1")).toBeInViewport();
  await notes.isRead();
});

test("“Zur Notiz” leads to the line also while the notes are being written", async ({
  app,
  notes,
}) => {
  const text = `Anfang\n${"Zeile\n".repeat(80)}- [ ] Blatt @[2026-10-20 10:00 MA3 Ue 2.1]\n${"Zeile\n".repeat(80)}`;
  await notes.open(text);
  await notes.goToEnd();
  await notes.mark(3);
  await app.block("MA3 Ue · 2.1").click();
  await app.button(/^\w+ Blatt.*Zur Notiz$/).click();
  await notes.isRead();
  await expect(notes.text).toBeFocused();
  await expect(notes.task("Blatt MA3 Ue 2.1")).toBeInViewport({ ratio: 1 });
  await notes.expectStored(text);
});

test("Tab leads on from the text to the header", async ({ notes, page }) => {
  await notes.open();
  await notes.write("Blatt");
  const isInHeader = () =>
    page.evaluate(() => !!document.activeElement?.closest("header"));
  await expect(async () => {
    await page.keyboard.press("Tab");
    expect(await isInHeader()).toBe(true);
  }).toPass({ intervals: [50], timeout: 5000 });
});

test("a press on an empty place of the header leaves the text", async ({
  notes,
  page,
}) => {
  await notes.open();
  await notes.write("Blatt");
  await expect(notes.text).toBeFocused();
  await page.mouse.click(page.viewportSize()!.width / 2, 2);
  await notes.isRead();
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe(
    "BODY",
  );
});

test("the names of the buttons that insert something stand in one line each, no word is broken", async ({
  app,
  page,
}) => {
  await app.open({ profiles: [plan()] });
  const bar = page.getByRole("toolbar", { name: "Einfügen" });
  await expect(bar.getByRole("button")).toHaveCount(4);
  const lines = await bar.getByRole("button").evaluateAll(async (buttons) => {
    await document.fonts.ready;
    return buttons.map((button) => {
      const name = [...button.childNodes].find((node) => node instanceof Text)!;
      const words = document.createRange();
      words.selectNode(name);
      const tops = [...words.getClientRects()].map(({ top }) => top);
      return `${name.textContent}: ${new Set(tops).size}`;
    });
  });
  expect(lines).toEqual([
    "Aufgabe: 1",
    "Überschrift: 1",
    "Link: 1",
    "Termin: 1",
  ]);
});

test("Ctrl+Enter in the text does what a press on the link does in which the caret stands", async ({
  notes,
  app,
  page,
}) => {
  await page
    .context()
    .route("https://example.org/", (route) =>
      route.fulfill({ body: "Skript" }),
    );
  const web = "[Skript](https://example.org/)";
  const text = `${web} und @[PHY SU], @[WEG SU] Ende`;
  await notes.open(text);
  await notes.goToEnd();
  await expect(notes.text).toHaveAttribute(
    "aria-keyshortcuts",
    "n Control+Enter Meta+Enter",
  );
  // Beside a link nothing happens.
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(notes.text).toHaveValue(text);
  await expect(notes.text).toBeFocused();

  await notes.mark(3);
  const [opened] = await Promise.all([
    page.waitForEvent("popup"),
    page.keyboard.press("ControlOrMeta+Enter"),
  ]);
  await expect(opened).toHaveURL("https://example.org/");
  await opened.close();
  await expect(notes.text).toHaveValue(text);

  await notes.mark(text.indexOf("PHY"));
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(app.block("PHY SU")).toBeFocused();

  await notes.goToEnd();
  await notes.mark(text.indexOf("WEG"));
  await page.keyboard.press("ControlOrMeta+Enter");
  const notice = page.getByRole("dialog").filter({ hasText: "WEG" });
  await expect(notice).toBeVisible();
  await expect(app.button("Als Text behalten", notice)).toBeVisible();
});

test("a second press on a link that leads nowhere closes its question again", async ({
  notes,
  page,
}) => {
  await notes.open("Blatt @[WEG SU]", { profiles: [plan()] });
  const { x, y, width, height } = (await notes.chip(/^WEG/).boundingBox())!;
  const pressAt = (share: number) =>
    page.mouse.click(x + width * share, y + height / 2);
  await pressAt(0.2);
  const question = page.getByRole("dialog").filter({ hasText: "WEG" });
  await expect(question).toBeVisible();
  // At another spot and later: else it is a double press.
  await page.waitForTimeout(600);
  await pressAt(0.8);
  await expect(question).toHaveCount(0);
});
