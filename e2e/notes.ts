import type { Locator, Page } from "@playwright/test";

import { expect, test as base, type App } from "./app";
import {
  CATALOG,
  profile,
  subject,
  SUBJECTS,
  timetable,
  weekly,
  type Profile,
  type Stored,
  type Subject,
} from "./data";

export const plan = (
  subjects: Subject[] = SUBJECTS,
  off: number[] = [],
  name = "Plan A",
): Profile => profile(name, [timetable("BEI3", subjects, { off })]);

/** The exercise of group 2.1 meets on Tuesdays from 10:00. */
export const CLASS = "@[2026-10-27 10:00 MA3 Ue 2.1]";
export const LIMIT = 1_000_000;

export const later = (subjects: Subject[] = SUBJECTS) =>
  subjects.map((one, i) =>
    i === 1
      ? { ...one, repeat: weekly("tuesday", "A", "10:15–11:45", "KA.102") }
      : one,
  );

export const TWICE_A_DAY = [
  subject("MA3", { repeat: weekly("monday", "A", "08:00–09:30") }),
  subject("MA3", { repeat: weekly("monday", "A", "10:00–11:30") }),
];

/** The panel with its two faces: a text area while writing, else a view of the same text */
export class Notes {
  readonly app: App;
  readonly text: Locator;
  readonly bar: Locator;
  readonly picker: Locator;
  readonly link: Locator;

  constructor(app: App) {
    this.app = app;
    this.text = app.notes;
    this.bar = app.page.getByRole("toolbar", { name: "Einfügen" });
    this.picker = app.page.getByRole("dialog", { name: "Termin verknüpfen" });
    this.link = app.page.getByRole("dialog", { name: "Link einfügen" });
  }

  async open(notes = "", stored: Stored = {}) {
    await this.app.open({
      profiles: [plan()],
      ...(notes !== "" && { notes }),
      ...stored,
    });
    await this.app.openPanel("Notizen");
    await expect(this.text).toBeVisible();
  }

  /** Shows the view: the focus goes elsewhere. */
  async read() {
    await this.app.press(
      this.app.page.getByRole("heading", { name: "Notizen", exact: true }),
    );
    await this.isRead();
  }

  async isRead() {
    await expect(this.text).toHaveJSProperty("tagName", "DIV");
  }

  async isWritten() {
    await expect(this.text).toHaveJSProperty("tagName", "TEXTAREA");
  }

  async isWriting() {
    return (await this.text.evaluate(({ tagName }) => tagName)) === "TEXTAREA";
  }

  /** Writes at the end of the text. */
  async write(text = "") {
    const { width, height } = (await this.text.boundingBox())!;
    const position = { x: width - 8, y: height - 8 };
    if (this.app.phone) await this.text.tap({ position });
    else await this.text.click({ position });
    await expect(this.text).toBeFocused();
    if (text !== "") await this.text.pressSequentially(text);
  }

  /** Goes to the end of the text without the mouse: a message may lie over it. */
  async goToEnd() {
    await this.app.page.keyboard.press("n");
    await expect(this.text).toBeFocused();
  }

  async mark(from: number, to = from) {
    await this.text.evaluate(
      (area: HTMLTextAreaElement, [from, to]) =>
        area.setSelectionRange(from!, to!),
      [from, to],
    );
  }

  async expectMarked(from: number, to = from) {
    await expect(this.text).toHaveJSProperty("selectionStart", from);
    await expect(this.text).toHaveJSProperty("selectionEnd", to);
  }

  async expectStored(text: string) {
    await expect
      .poll(async () =>
        JSON.parse((await this.app.stored("tt.notes.v1")) ?? '""'),
      )
      .toBe(text);
  }

  insert(what: "Aufgabe" | "Überschrift" | "Link" | "Termin") {
    return this.app.press(this.app.button(what, this.bar));
  }

  task(text: string) {
    return this.text.getByRole("checkbox", {
      name: `Aufgabe: ${text}`,
      exact: true,
    });
  }

  chip(name: string | RegExp) {
    return this.text.getByRole("button", { name, exact: true });
  }

  field(name: "Text" | "Adresse") {
    return this.link.getByRole("textbox", { name, exact: true });
  }

  get search() {
    return this.picker.getByRole("textbox", { name: "Termin suchen" });
  }

  /** A class in the picker, by the start of its name */
  row(start: string) {
    return this.picker
      .getByRole("button")
      .filter({ hasText: new RegExp(`^${start.replaceAll(".", "\\.")}`) });
  }

  dates(row: number) {
    return this.app.button(/^Weitere Termine von/, this.picker).nth(row);
  }

  insertIn(popup: Locator) {
    return this.app.button("Einfügen", popup);
  }
}

/** The place of a word in the view, for a press on it */
export const placeOf = async (notes: Notes, word: string) => {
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

export const test = base.extend<{ notes: Notes }>({
  catalog: CATALOG,
  notes: async ({ app }, provide) => provide(new Notes(app)),
});

/** The app in another tab, which writes the notes */
export async function otherTab(page: Page) {
  const other = await page.context().newPage();
  await other.goto("/");
  await page.bringToFront();
  return {
    write: (text: string) =>
      other.evaluate(
        (text) => localStorage.setItem("tt.notes.v1", JSON.stringify(text)),
        text,
      ),
  };
}

export const CONTROL = process.platform === "darwin" ? "Meta" : "Control";
