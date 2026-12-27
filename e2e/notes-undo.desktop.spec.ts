import { expect, WITHOUT_MOTION } from "./app";
import { Editor } from "./classes";
import { profile } from "./data";
import {
  CLASS,
  CONTROL,
  otherTab,
  plan,
  test as base,
  type Notes,
} from "./notes";

/** Every text the notes have had: undo leads to an earlier one, redo to a later one, and nothing else is ever there. */
class Past {
  readonly notes: Notes;
  private texts: string[];
  /** Where in there the notes may be: a text can be there twice. */
  private at: number[];
  /** How many steps undo has gone back since the last change */
  undone = 0;

  constructor(notes: Notes, text: string) {
    this.notes = notes;
    this.texts = [text];
    this.at = [0];
  }

  get now() {
    return this.texts[this.at[0]];
  }

  /** The notes were changed, one text after the other. */
  async changed(...texts: string[]) {
    this.texts.length = Math.max(...this.at) + 1;
    this.texts.push(...texts);
    this.at = [this.texts.length - 1];
    this.undone = 0;
    await this.notes.expectStored(this.now);
  }

  /** Another tab wrote it: a view says it without its marks. */
  async expectShown() {
    const isWriting = await this.notes.isWriting();
    await expect
      .poll(() =>
        isWriting
          ? this.notes.text.inputValue()
          : this.notes.text.textContent(),
      )
      .toBe(
        isWriting
          ? this.now
          : this.now.replace(/^(- \[[ x]\]|#) /gm, "").replaceAll("\n", ""),
      );
  }

  /** Whether it led to another text */
  async undo() {
    await this.notes.app.page.keyboard.press(`${CONTROL}+z`);
    const last = Math.max(...this.at);
    const isMoved = await this.moved((place) => place < last);
    if (isMoved) this.undone++;
    return isMoved;
  }

  async redo() {
    await this.notes.app.page.keyboard.press(`${CONTROL}+Shift+z`);
    const first = Math.min(...this.at);
    return this.moved((place) => place > first);
  }

  /** All the way back to the first text and forward to the last one */
  async expectWhole() {
    while (this.now !== this.texts[0])
      expect(await this.undo(), `on from ${JSON.stringify(this.now)}`).toBe(
        true,
      );
    expect(await this.undo()).toBe(false);
    while (this.now !== this.texts.at(-1))
      expect(await this.redo(), `on from ${JSON.stringify(this.now)}`).toBe(
        true,
      );
    expect(await this.redo()).toBe(false);
  }

  private async moved(isThere: (place: number) => boolean) {
    const stored = await this.notes.app.stored("tt.notes.v1");
    const found: string = JSON.parse(stored ?? '""');
    if (await this.notes.isWriting())
      expect(await this.notes.text.inputValue()).toBe(found);
    if (found === this.now) return false;
    const places = this.texts.flatMap((text, i) =>
      text === found && isThere(i) ? i : [],
    );
    expect(places, `nobody wrote ${JSON.stringify(found)}`).not.toEqual([]);
    this.at = places;
    return true;
  }
}

const test = base.extend<{ begin: (text?: string) => Promise<Past> }>({
  begin: async ({ notes }, provide) =>
    provide(async (text = "") => {
      await notes.open(text, {
        profiles: [plan(), profile("Plan B")],
        active: "Plan A",
      });
      return new Past(notes, text);
    }),
});
test.use(WITHOUT_MOTION);

/** The texts while somebody types `typed` behind `start` */
const typed = (start: string, typed: string) =>
  Array.from(typed, (_, i) => start + typed.slice(0, i + 1));

test.describe("undo leads back through all that was typed, and redo forth again, after", () => {
  test("a task was ticked in the view", async ({ begin, notes }) => {
    const past = await begin();
    await notes.write("- [ ] eins\nzwei drei");
    await past.changed(...typed("", "- [ ] eins\nzwei drei"));
    await notes.read();
    await notes.task("eins").click();
    await past.changed("- [x] eins\nzwei drei");
    await notes.write(" vier");
    await past.changed(...typed("- [x] eins\nzwei drei", " vier"));
    await past.expectWhole();
  });

  test("a line was deleted and a task ticked", async ({ begin, notes }) => {
    const past = await begin("- [ ] Blatt abgeben\nzweite Zeile\nEnde");
    await notes.write();
    await notes.mark(19, 32);
    await notes.text.press("Delete");
    await past.changed("- [ ] Blatt abgeben\nEnde");
    await notes.read();
    await notes.task("Blatt abgeben").click();
    await past.changed("- [x] Blatt abgeben\nEnde");
    await notes.write();
    await past.expectWhole();
  });

  for (const isWriting of [true, false])
    test(`another tab wrote, while the text is ${isWriting ? "written" : "read"}`, async ({
      begin,
      notes,
      page,
    }) => {
      const past = await begin();
      await notes.write("Blatt eins");
      await past.changed(...typed("", "Blatt eins"));
      const other = await otherTab(page);
      if (!isWriting) await notes.read();
      for (const text of [
        "Oben eine Zeile\nBlatt eins",
        "Oben eine Zeile\nund noch eine\nBlatt eins",
      ]) {
        await other.write(text);
        await past.changed(text);
        await past.expectShown();
      }
      await notes.write(" !");
      await past.changed(...typed(past.now, " !"));
      await past.expectWhole();
    });

  test("notes were uploaded", async ({ app, begin, notes }) => {
    const past = await begin();
    await notes.write("alt\nund älter");
    await past.changed(...typed("", "alt\nund älter"));
    await app.upload(app.button("Notizen aus einer Textdatei hochladen"), {
      name: "neu.txt",
      text: "neu\nalt\nviel neuer",
    });
    await past.changed("neu\nalt\nviel neuer");
    await notes.goToEnd();
    await notes.text.pressSequentially("!");
    await past.changed("neu\nalt\nviel neuer!");
    await past.expectWhole();
  });

  test("a link followed its class", async ({ app, begin, notes }) => {
    const past = await begin(`Blatt ${CLASS}`);
    await notes.write(" eins");
    await past.changed(...typed(`Blatt ${CLASS}`, " eins"));
    await app.block("MA3 Ue · 2.1").click();
    await app.button("Termin bearbeiten").click();
    const editor = new Editor(app);
    await editor.field("Beginn").fill("10:15");
    await editor.press("Speichern");
    await editor.expectClosed();
    const moved = `Blatt ${CLASS.replace("10:00", "10:15")} eins`;
    await past.changed(moved);
    await notes.goToEnd();
    await notes.text.pressSequentially("!");
    await past.changed(`${moved}!`);
    await past.expectWhole();
  });

  test("another profile was opened", async ({ app, begin, notes }) => {
    const past = await begin(CLASS);
    await notes.write(" eins");
    await past.changed(...typed(CLASS, " eins"));
    await app.button(/^Plan A:/).click();
    await app.dialog.getByText("Plan B", { exact: true }).click();
    await expect(notes.chip("MA3 Ue 2.1 Di 27.10.")).toBeVisible();
    await notes.goToEnd();
    await notes.text.pressSequentially("!");
    await past.changed(`${CLASS} eins!`);
    await past.expectWhole();
  });
});

test("undo pressed too often in a field leaves what was written before to be undone", async ({
  begin,
  browserName,
  notes,
  page,
}) => {
  test.skip(
    browserName === "webkit",
    "it counts a refused step as undone: the notes begin anew",
  );
  const past = await begin();
  await notes.write("Blatt");
  await past.changed(...typed("", "Blatt"));
  await notes.insert("Link");
  await notes.field("Text").pressSequentially("a");
  for (let i = 0; i < 2; i++) await page.keyboard.press(`${CONTROL}+z`);
  await notes.expectStored("Blatt");
  await page.keyboard.press("Escape");
  await expect(notes.text).toBeFocused();
  expect(await past.undo()).toBe(true);
});

test.describe("undo and redo write nothing that nobody wrote, after", () => {
  test("another tab wrote behind the fields of a link", async ({
    app,
    begin,
    notes,
    page,
  }) => {
    const past = await begin();
    await notes.write("Blatt eins");
    await past.changed(...typed("", "Blatt eins"));
    const other = await otherTab(page);
    await notes.insert("Link");
    await other.write("Oben eine Zeile\nBlatt eins");
    await expect(notes.text).toHaveValue(/^Oben/);
    await past.changed("Oben eine Zeile\nBlatt eins");
    await notes.field("Adresse").fill("example.org");
    await app.press(notes.insertIn(notes.link));
    await past.changed("Oben eine Zeile\nBlatt eins https://example.org/ ");
    for (let i = 0; i < 3; i++) await past.undo();
    for (let i = 0; i < 3; i++) await past.redo();
    expect(past.now).toContain("example.org");
  });

  test("the keys were pressed more often in a field than something was typed there", async ({
    begin,
    notes,
    page,
  }) => {
    const past = await begin();
    await notes.write("Mitte Ende");
    await past.changed(...typed("", "Mitte Ende"));
    await notes.mark(0);
    await notes.text.pressSequentially("Oben ");
    await past.changed(
      ...typed("", "Oben ").map((text) => `${text}Mitte Ende`),
    );
    await notes.insert("Link");
    await notes.field("Text").pressSequentially("a");
    for (let i = 0; i < 3; i++) await page.keyboard.press(`${CONTROL}+z`);
    await notes.expectStored("Oben Mitte Ende");
    await page.keyboard.press("Escape");
    await expect(notes.text).toBeFocused();
    for (let i = 0; i < 3; i++) await past.undo();
    for (let i = 0; i < 3; i++) await past.redo();
  });

  test("the panel was closed and the notes changed", async ({
    app,
    begin,
    notes,
    page,
  }) => {
    const past = await begin();
    await notes.write("Blatt eins");
    await past.changed(...typed("", "Blatt eins"));
    const other = await otherTab(page);
    await app.button("Notizen").click();
    await expect(notes.text).toHaveCount(0);
    await other.write("Oben eine Zeile\nBlatt eins");
    await past.changed("Oben eine Zeile\nBlatt eins");
    await app.button("Notizen").click();
    await notes.write();
    for (let i = 0; i < 3; i++) await past.undo();
    for (let i = 0; i < 3; i++) await past.redo();
  });

  test("the notes were all taken away while they were read", async ({
    begin,
    notes,
    page,
  }) => {
    const past = await begin();
    await notes.write("Blatt eins");
    await past.changed(...typed("", "Blatt eins"));
    const other = await otherTab(page);
    await notes.read();
    await other.write("");
    await notes.isWritten();
    await expect(notes.text).toHaveValue("");
    await past.changed("");
    await notes.write("zwei");
    await past.changed(...typed("", "zwei"));
    for (let i = 0; i < 3; i++) await past.undo();
    for (let i = 0; i < 3; i++) await past.redo();
  });

  test("another tab wrote something else in the place of all", async ({
    begin,
    notes,
    page,
  }) => {
    const past = await begin();
    await notes.write("\n\n");
    await past.changed("\n", "\n\n");
    const other = await otherTab(page);
    await other.write("eins");
    await past.changed("eins");
    await past.expectShown();
    for (let i = 0; i < 3; i++) await past.undo();
    for (let i = 0; i < 3; i++) await past.redo();
  });

  test("the keys are pressed while the text is read", async ({
    begin,
    notes,
    page,
  }) => {
    const past = await begin();
    await notes.write("- [ ] eins");
    await past.changed(...typed("", "- [ ] eins"));
    await notes.read();
    await notes.task("eins").click();
    await past.changed("- [x] eins");
    await page.keyboard.press(`${CONTROL}+z`);
    await page.keyboard.press(`${CONTROL}+Shift+z`);
    await notes.expectStored("- [x] eins");
    await notes.write();
    await past.expectWhole();
  });
});

/** The same numbers at every run */
function numbersFrom(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) % below;
  };
}

const signs = (text: string) =>
  Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment);

const SEEDS = [1, 5, 6];
const STEPS = 60;

for (const seed of SEEDS)
  test(`whatever somebody does in whatever order: ${seed}`, async ({
    begin,
    browserName,
    notes,
    page,
  }) => {
    test.slow();
    const past = await begin("- [ ] eins\nzwei\n- [ ] drei\nEnde");
    const other = await otherTab(page);
    const below = numbersFrom(seed);
    /** A place between two signs of the text */
    const place = () => {
      const all = signs(past.now);
      return all.slice(0, below(all.length + 1)).join("").length;
    };
    const range = () => {
      const [one, two] = [place(), place()];
      return { from: Math.min(one, two), to: Math.max(one, two) };
    };
    const written = (from: number, to: number, text: string) =>
      past.now.slice(0, from) + text + past.now.slice(to);
    const writing = async () => {
      if (await notes.isWriting()) return;
      if (past.now && below(2)) await notes.write();
      else await notes.goToEnd();
    };
    let count = 0;
    const word = () => {
      count++;
      return [`w${count}`, ` ä${count}📎`, `\n- [ ] t${count}`, `#${count}\n`][
        below(4)
      ];
    };

    const steps = {
      async type() {
        await writing();
        const from = place();
        const to = below(4) ? from : range().to;
        const text = word();
        await notes.mark(Math.min(from, to), Math.max(from, to));
        await notes.text.pressSequentially(text);
        await past.changed(
          ...signs(text).map((_, i, all) =>
            written(
              Math.min(from, to),
              Math.max(from, to),
              all.slice(0, i + 1).join(""),
            ),
          ),
        );
      },
      async delete() {
        await writing();
        const { from, to } = range();
        if (from === to) return;
        await notes.mark(from, to);
        await notes.text.press(below(2) ? "Delete" : "Backspace");
        await past.changed(written(from, to, ""));
      },
      async "delete signs"() {
        await writing();
        let at = place();
        await notes.mark(at);
        for (const sign of signs(past.now.slice(0, at))
          .slice(-1 - below(6))
          .reverse()) {
          await page.keyboard.press("Backspace");
          await past.changed(written(at - sign.length, at, ""));
          at -= sign.length;
        }
      },
      async paste() {
        await writing();
        const { from, to } = range();
        if (from === to) return;
        const text = past.now.slice(from, to);
        await notes.mark(from, to);
        await page.keyboard.press(`${CONTROL}+c`);
        const at = place();
        await notes.mark(at);
        await page.keyboard.press(`${CONTROL}+v`);
        await past.changed(written(at, at, text));
      },
      async tick() {
        const boxes = [...past.now.matchAll(/^- \[([ x])\] /gm)];
        if (!boxes.length) return;
        if (await notes.isWriting()) await notes.read();
        const i = below(boxes.length);
        await notes.text.getByRole("checkbox").nth(i).click();
        const { index, 1: mark } = boxes[i];
        await past.changed(
          written(index + 3, index + 4, mark === " " ? "x" : " "),
        );
      },
      async "another tab"() {
        const { from, to } = range();
        const text = written(
          from,
          below(2) ? from : to,
          below(4) ? word() : "",
        );
        if (text === past.now) return;
        await other.write(text);
        await past.changed(text);
        await past.expectShown();
      },
      async leave() {
        if (past.now && (await notes.isWriting())) await notes.read();
      },
      async undo() {
        await writing();
        for (let i = below(4); i >= 0; i--) await past.undo();
        if (below(2)) await steps.redo();
      },
      async redo() {
        await writing();
        for (let i = below(4); i >= 0; i--) {
          // WebKit on Linux, unlike Safari, keeps what could be redone before something new was typed.
          if (browserName === "webkit" && past.undone-- <= 0) return;
          await past.redo();
        }
      },
    };
    const names = Object.keys(steps) as (keyof typeof steps)[];
    for (let i = 0; i < STEPS; i++) {
      const name = names[below(names.length)];
      await test.step(name, steps[name]);
    }
  });
