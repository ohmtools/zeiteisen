import { flush } from "solid-js";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";

import {
  area,
  face,
  openNotes,
  stored,
  writeAt,
  writeInAnotherTab,
} from "./testing";

const linesOf = (count: number) =>
  Array.from({ length: count }, (_, i) => `- [ ] Blatt ${i}`);
const LINES = linesOf(1000);
const LONG = LINES.join("\n");

describe("long notes", () => {
  it("are not made as a whole before anything is seen, but all of it comes", async () => {
    const notes = await openNotes("kurz");
    const counts: number[] = [];
    new MutationObserver(() => counts.push(face().children.length)).observe(
      face(),
      { childList: true },
    );
    writeInAnotherTab(linesOf(1500).join("\n"));
    flush();
    expect(notes.lines()).toHaveLength(1500);
    await expect.poll(() => face().children.length).toBe(1500);
    expect(counts[0]).toBeGreaterThan(50);
    expect(counts[0]).toBeLessThan(500);
  });

  it("are not made as a whole either when they come after something was written", async () => {
    const notes = await openNotes("kurz");
    writeAt(notes, 4);
    area().blur();
    flush();
    const counts: number[] = [];
    new MutationObserver(() => counts.push(face().children.length)).observe(
      face(),
      { childList: true },
    );
    writeInAnotherTab(linesOf(1500).join("\n"));
    flush();
    await expect.poll(() => face().children.length).toBe(1500);
    expect(counts[0]).toBeLessThan(500);
  });

  it("that were pasted come in portions, too, and lead to the line that was written", async () => {
    const notes = await openNotes("kurz");
    writeAt(notes, 4);
    area().value = `kurz\n${LONG}`;
    area().dispatchEvent(new InputEvent("input", { bubbles: true }));
    flush();
    const { length } = area().value;
    area().setSelectionRange(length, length);
    area().scrollTop = area().scrollHeight;
    area().blur();
    flush();
    expect(face().children.length).toBeLessThan(500);
    await expect.poll(() => face().children.length).toBe(1001);
    const box = page.getByRole("checkbox", { name: "Aufgabe: Blatt 999" });
    await expect.element(box).toBeInViewport();
  });

  it("lead to their last line at once", async () => {
    const notes = await openNotes("kurz");
    writeInAnotherTab(LONG);
    flush();
    notes.ask({ kind: "show", from: LONG.lastIndexOf("- [ ]") });
    const box = page.getByRole("checkbox", { name: "Aufgabe: Blatt 999" });
    await expect.element(box).toBeInViewport();
  });

  it("are all there after writing, which makes no line anew but the one that changed", async () => {
    const notes = await openNotes(LONG);
    await expect.poll(() => face().children.length).toBe(1000);
    const before = [...face().children];
    writeAt(notes, LONG.indexOf("\n"));
    document.execCommand("insertText", false, "!");
    document.execCommand("insertLineBreak");
    area().blur();
    flush();
    const after = [...face().children];
    expect(after).toHaveLength(1001);
    expect(after.filter((line) => !before.includes(line))).toHaveLength(2);
    expect(after[0]).toHaveTextContent("Blatt 0!");
  });
});

it("a box that is ticked stays the same one, as does the focus on it", async () => {
  await openNotes("- [ ] eins\n- [ ] eins\n\n");
  const box = page.getByRole("checkbox").last();
  const element = box.element() as HTMLElement;
  element.focus();
  await box.click();
  expect(stored()).toBe("- [ ] eins\n- [x] eins\n\n");
  expect(element).toHaveFocus();
  expect(box.element()).toBe(element);
  await expect.element(box).toBeChecked();
});

it("a press on any part of a box ticks that one, also above another task", async () => {
  await openNotes("- [ ] eins\n- [ ] zwei");
  const box = page.getByRole("checkbox").first().element();
  const { left, width, top, bottom } = box.getBoundingClientRect();
  for (const y of [top + 1, bottom - 1])
    expect(document.elementFromPoint(left + width / 2, y)).toBe(box);
});

it("only one of the two faces is there for screen readers", async () => {
  const notes = await openNotes("eins");
  const texts = page.getByRole("textbox");
  expect(texts.elements()).toHaveLength(1);
  writeAt(notes, 0);
  expect(texts.elements()).toEqual([area()]);
});
