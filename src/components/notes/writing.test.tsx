import { flush } from "solid-js";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";

import { frames, onWednesday } from "~/components/testing";
import { NOTES } from "~/lib/storage";
import {
  area,
  face,
  openNotes,
  stored,
  withLetters,
  writeAt,
  writeInAnotherTab,
} from "./testing";

onWednesday();

const PHONE = [390, 844] as const;
const PHONE_ON_ITS_SIDE = [844, 390] as const;
const TABLET = [834, 1194] as const;

const LINES = Array.from({ length: 200 }, (_, i) => `Zeile ${i}`);
const LONG = LINES.join("\n");
const button = (name: string) => page.getByRole("button", { name });

/** Where the line of the caret is, with lines that do not wrap */
const isCaretSeen = () => {
  const { value, selectionEnd, scrollTop, clientHeight } = area();
  const place = value.slice(0, selectionEnd).split("\n").length - 1;
  const line = parseFloat(getComputedStyle(area()).lineHeight);
  const top = 8 + place * line - scrollTop;
  return top >= 0 && top + line <= clientHeight;
};

/** The middle of the row of a place in the text that is written, in the window */
function rowOf(place: number) {
  const { value, clientWidth, scrollTop } = area();
  const copy = document.createElement("div");
  const { font, lineHeight, padding } = getComputedStyle(area());
  Object.assign(copy.style, {
    font,
    lineHeight,
    padding,
    position: "absolute",
    width: `${clientWidth}px`,
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
  });
  copy.textContent = value;
  document.body.append(copy);
  const letter = new Range();
  letter.setStart(copy.firstChild!, place);
  letter.setEnd(copy.firstChild!, place + 1);
  const { top, bottom } = letter.getBoundingClientRect();
  const inText = (top + bottom) / 2 - copy.getBoundingClientRect().top;
  copy.remove();
  const { top: edge } = area().getBoundingClientRect();
  return edge + area().clientTop + inText - scrollTop;
}

describe("the line that is written stays where it is", () => {
  const TASKS = Array.from(
    { length: 60 },
    (_, i) => `- [ ] Blatt ${i} @[2026-10-22 08:00 MA3 SU] abgeben`,
  ).join("\n");
  const middleOf = (element: Element) => {
    const { top, bottom } = element.getBoundingClientRect();
    return (top + bottom) / 2;
  };
  const sizes = [
    ["a phone", PHONE],
    ["a wide window", [1440, 900]],
  ] as const;

  it.each(sizes)(
    "%s: from a press on it on, though links take more rows as they are written",
    async (_, size) => {
      await openNotes(TASKS, { size });
      const word = page.getByText("Blatt 57");
      face().scrollTop = face().scrollHeight;
      const y = middleOf(word.element());
      await word.click();
      expect(area()).toHaveFocus();
      const into = area().selectionEnd - TASKS.indexOf("Blatt 57");
      expect(into).toBeGreaterThan(0);
      expect(into).toBeLessThan("Blatt 57".length);
      expect(Math.abs(rowOf(area().selectionEnd) - y)).toBeLessThan(12);
    },
  );

  it.each(sizes)("%s: once it is read again", async (_, size) => {
    const notes = await openNotes(TASKS, { size });
    const place = TASKS.indexOf("Blatt 30");
    writeAt(notes, place);
    area().scrollTop += rowOf(place) - middleOf(area());
    const y = rowOf(place);
    area().blur();
    flush();
    const word = page.getByText("Blatt 30").element();
    expect(Math.abs(middleOf(word) - y)).toBeLessThan(1);
  });

  it("once it is read again, also if it begins above what is seen", async () => {
    const words = Array.from({ length: 150 }, (_, i) => `Wort ${i}`).join(", ");
    const text = [TASKS, words, TASKS].join("\n");
    const notes = await openNotes(text);
    const place = text.indexOf("Wort 100,");
    writeAt(notes, place);
    area().scrollTop += rowOf(place) - area().getBoundingClientRect().top - 30;
    const y = rowOf(place);
    area().blur();
    flush();
    const texts = document.createTreeWalker(
      face().children[60],
      NodeFilter.SHOW_TEXT,
    );
    const line = texts.nextNode()!;
    const word = new Range();
    word.setStart(line, words.indexOf("Wort 100,"));
    word.setEnd(line, words.indexOf("Wort 100,") + 1);
    const { top, bottom } = word.getBoundingClientRect();
    expect(Math.abs((top + bottom) / 2 - y)).toBeLessThan(12);
  });

  it("once it is read again, also behind links that take fewer rows then", async () => {
    const link = `[Folien](https://example.org/${"a1b2c3d4".repeat(12)})`;
    const line = `${`${link} `.repeat(6)}geschrieben ${"Wort ".repeat(40)}`;
    const text = [TASKS, line, TASKS].join("\n");
    const notes = await openNotes(text);
    const place = text.indexOf("geschrieben");
    writeAt(notes, place);
    area().scrollTop += rowOf(place) - area().getBoundingClientRect().top - 60;
    area().blur();
    flush();
    const element = [...face().querySelectorAll("span")].find((one) =>
      one.textContent.includes("geschrieben"),
    )!;
    const word = new Range();
    const at = element.textContent.indexOf("geschrieben");
    word.setStart(element.firstChild!, at);
    word.setEnd(element.firstChild!, at + "geschrieben".length);
    const seen = face().getBoundingClientRect();
    const { top, bottom } = word.getBoundingClientRect();
    expect(top).toBeGreaterThanOrEqual(seen.top);
    expect(bottom).toBeLessThanOrEqual(seen.bottom);
  });

  it("from a press right before a link whose address takes several rows", async () => {
    const address = `https://example.org/${"a1b2c3d4".repeat(25)}`;
    const text = Array.from(
      { length: 60 },
      (_, i) => `vor ${i} [Plan](${address})`,
    ).join("\n");
    await openNotes(text);
    const word = page.getByText("vor 57").element();
    face().scrollTop = face().scrollHeight;
    const y = middleOf(word);
    const clientX = word.getBoundingClientRect().right - 1;
    word.dispatchEvent(
      new MouseEvent("click", {
        bubbles: true,
        detail: 1,
        clientX,
        clientY: y,
      }),
    );
    flush();
    const place = text.indexOf("vor 57");
    expect(area().selectionEnd).toBe(place + "vor 57 ".length);
    // The caret may stand at the end of this row or at the start of the next one.
    expect(Math.abs(rowOf(place) - y)).toBeLessThan(30);
  });

  it("the end of the notes is in sight as writing begins there, also above a phone's keyboard", async () => {
    const notes = await openNotes(LONG, { size: PHONE });
    notes.ask({ kind: "write" });
    flush();
    expect(area().selectionEnd).toBe(LONG.length);
    expect(isCaretSeen()).toBe(true);
    await frames();
    await page.viewport(390, 500);
    await expect.poll(isCaretSeen).toBe(true);
  });
});

describe("another tab writes", () => {
  it("several times above the caret, which stays at its word", async () => {
    const notes = await openNotes("eins\nzwei");
    writeAt(notes, 7);
    for (const typed of ["n", "nu", "nul", "null"]) {
      writeInAnotherTab(`${typed}\neins\nzwei`);
      if (typed !== "nu") flush();
    }
    flush();
    await userEvent.keyboard("X");
    expect(stored()).toBe("null\neins\nzwXei");
  });

  it("several times around an open popup, which inserts at its place", async () => {
    const notes = await openNotes("eins\nsiehe Plan, bitte\ndrei");
    writeAt(notes, 11, 15);
    await button("Link").click();
    const address = page.getByRole("textbox", { name: "Adresse" });
    await address.fill("a.de");
    for (const [above, below] of [
      ["null\n", ""],
      ["null\n", "vier"],
      ["null\nund\n", "vier"],
      ["und\n", "vier"],
      ["und\n", "vier\nfünf"],
    ]) {
      writeInAnotherTab(`${above}eins\nsiehe Plan, bitte\ndrei${below}`);
      flush();
    }
    await button("Einfügen").click();
    await expect
      .poll(stored)
      .toBe("und\neins\nsiehe [Plan](https://a.de/), bitte\ndreivier\nfünf");
  });

  it("a moment ago, of which nobody has told yet: what is typed here goes into it", async () => {
    const notes = await openNotes("eins\nzwei");
    writeAt(notes, 7);
    localStorage.setItem(NOTES.key, NOTES.write("null\neins\nzwei"));
    await userEvent.keyboard("XY");
    expect(stored()).toBe("null\neins\nzwXYei");
    expect(area().value).toBe("null\neins\nzwXYei");
  });

  it("while somebody has scrolled away from the caret to read", async () => {
    const notes = await openNotes(LONG);
    writeAt(notes, LONG.length);
    area().scrollTop = 200;
    writeInAnotherTab(`${LONG}\nund`);
    flush();
    expect(area().scrollTop).toBe(200);
  });
});

it("the notes stay at the place that was read as the fields of a link open", async () => {
  await openNotes(LONG);
  face().scrollTop = 1000;
  await button("Link").click();
  await expect.element(page.getByRole("dialog")).toBeVisible();
  const written = document.querySelector("textarea")!;
  expect(written).toBeVisible();
  expect(written.scrollTop).toBe(1000);
});

describe("in a window of another size", () => {
  it.each([
    ["a phone is turned", PHONE, PHONE_ON_ITS_SIDE],
    ["a phone is turned back", PHONE_ON_ITS_SIDE, PHONE],
    ["a window gets lower", [1440, 900], [1440, 500]],
    ["a window gets narrower", [1440, 900], TABLET],
  ] as const)(
    "%s: the line of the caret stays in sight",
    async (_, from, to) => {
      const notes = await openNotes(LONG, { size: from });
      const place = LONG.indexOf("Zeile 100") + 3;
      writeAt(notes, place);
      // It is the last one to be seen.
      area().scrollTop =
        8 +
        101 * parseFloat(getComputedStyle(area()).lineHeight) -
        area().clientHeight;
      expect(isCaretSeen()).toBe(true);
      await frames();
      await page.viewport(to[0], to[1]);
      await frames();
      expect(area()).toHaveFocus();
      expect(area().selectionEnd).toBe(place);
      await expect.poll(isCaretSeen).toBe(true);
    },
  );

  it.each([
    ["two apps beside each other become one", [507, 834], [1194, 834]],
    ["a small tablet is turned", [744, 1133], [1133, 744]],
  ] as const)(
    "%s: the line of the caret stays in sight, though the letters get smaller",
    async (_, from, to) => {
      const notes = await openNotes(LONG, { size: from });
      writeAt(notes, LONG.indexOf("Zeile 150") + 3);
      const line = parseFloat(getComputedStyle(area()).lineHeight);
      area().scrollTop = 8 + 150 * line - 200;
      expect(isCaretSeen()).toBe(true);
      await frames();
      await page.viewport(to[0], to[1]);
      await frames();
      await expect.poll(isCaretSeen).toBe(true);
    },
  );

  it("the place somebody has scrolled to stays, away from the caret", async () => {
    const notes = await openNotes(LONG);
    writeAt(notes, LONG.length);
    await frames();
    area().scrollTop = 200;
    await page.viewport(1440, 500);
    await frames();
    await frames();
    expect(area().scrollTop).toBe(200);
  });

  it("somebody has scrolled away from the caret, which is not brought back", async () => {
    const notes = await openNotes(LONG);
    writeAt(notes, 3);
    await frames();
    area().scrollTop = 1000;
    await frames();
    await page.viewport(1440, 500);
    await frames();
    expect(area().scrollTop).toBe(1000);
  });

  it("Ctrl+Z takes back also what was typed before", async () => {
    const notes = await openNotes("a", { size: PHONE });
    writeAt(notes, 1);
    await userEvent.keyboard("bc");
    await page.viewport(...PHONE_ON_ITS_SIDE);
    await frames();
    expect(area()).toHaveFocus();
    for (let i = 0; i < 3; i++)
      await userEvent.keyboard("{Control>}z{/Control}");
    expect(stored()).toBe("a");
  });
});

it.each([
  ["Link", "Adresse"],
  ["Termin", "Termin suchen"],
])("%s: Ctrl+Z in its field leaves the notes alone", async (popup, name) => {
  const notes = await openNotes("a");
  writeAt(notes, 1);
  await userEvent.keyboard("bc");
  await button(popup).click();
  const field = page.getByRole("textbox", { name });
  await field.click();
  await userEvent.keyboard("x");
  for (let i = 0; i < 4; i++) await userEvent.keyboard("{Control>}z{/Control}");
  expect(stored()).toBe("abc");
  await expect.element(field).toHaveFocus();
});

it.each([
  { event: new Event("input", { bubbles: true }) },
  { event: new InputEvent("input", { bubbles: true }) },
])(
  "an extension of the browser corrects a word, and undo writes nothing else: $event.constructor.name",
  async ({ event }) => {
    const notes = await openNotes("");
    writeAt(notes, 0);
    await userEvent.keyboard("eins zwo drei");
    area().value = "eins zwei drei";
    area().setSelectionRange(9, 9);
    area().dispatchEvent(event);
    flush();
    expect(stored()).toBe("eins zwei drei");
    expect(area()).toHaveFocus();
    expect(area().selectionEnd).toBe(9);
    for (const key of ["z", "z", "{Shift>}z{/Shift}", "{Shift>}z{/Shift}"]) {
      await userEvent.keyboard(`{Control>}${key}{/Control}`);
      expect(stored()).toBe("eins zwei drei");
    }
  },
);

it("another window takes the focus, and the text stays as it is written", async () => {
  const notes = await openNotes("eins");
  writeAt(notes, 2);
  // The document keeps its focused element.
  area().dispatchEvent(new FocusEvent("blur"));
  flush();
  expect(area().selectionEnd).toBe(2);
});

it.each(["Aufgabe", "Link"])(
  "%s: what was inserted is in sight",
  async (what) => {
    await openNotes(LONG);
    expect(face().scrollTop).toBe(0);
    await button(what).click();
    if (what === "Link") {
      await page.getByRole("textbox", { name: "Adresse" }).fill("a.de");
      await button("Einfügen").click();
    }
    await expect.poll(stored).not.toBe(LONG);
    await expect.poll(isCaretSeen).toBe(true);
    expect(area()).toHaveFocus();
  },
);

it.each([
  ["wide", [1440, 900]],
  ["a tablet", TABLET],
  ["a phone turned sideways", PHONE_ON_ITS_SIDE],
] as const)("%s: Shift+Tab leads from the text to the bar", async (_, size) => {
  const notes = await openNotes("eins", { size });
  writeAt(notes, 4);
  await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
  await frames();
  await expect.element(button("Termin")).toHaveFocus();
  await frames();
  await expect.element(button("Termin")).toHaveFocus();
});

describe("somebody is led to a line", () => {
  const place = LONG.indexOf("Zeile 100");
  const line = () => face().children[100];
  const isLit = () => line().classList.contains("bg-accent");

  it.each([false, true])(
    "at once, with the focus on the notes; writing before: %s",
    async (isWriting) => {
      const notes = await openNotes(LONG);
      if (isWriting) writeAt(notes, 0);
      notes.ask({ kind: "show", from: place });
      flush();
      const all = face().getBoundingClientRect();
      const { top, height } = line().getBoundingClientRect();
      expect(
        Math.abs(top + height / 2 - all.top - all.height / 2),
      ).toBeLessThan(2);
      expect(face()).toHaveFocus();
      expect(isLit()).toBe(true);
      await frames();
      expect(face()).toHaveFocus();
      expect(stored()).toBe(LONG);
    },
  );

  it("once, not again as the panel opens the next time", async () => {
    const notes = await openNotes(LONG, { size: TABLET });
    notes.ask({ kind: "show", from: place });
    flush();
    await button("Schließen").click();
    await expect.element(page.getByText("Zeile 100")).not.toBeInTheDocument();
    await userEvent.keyboard("n");
    await userEvent.keyboard("{Escape}");
    await expect.poll(() => face().tagName).toBe("DIV");
    expect(isLit()).toBe(false);
  });
});

it.each([
  [360, 740, 16, 1],
  [...PHONE_ON_ITS_SIDE, 16, 1],
  [...TABLET, 16, 1],
  [1440, 900, 16, 1],
  [1440, 900, 24, 1],
  [390, 844, 32, 2],
])(
  "at %i × %i with letters of %i px the bar has its buttons in as many rows as they need (%i), of one width that holds their words",
  async (width, height, letters, rows) => {
    withLetters(letters);
    await openNotes("", { size: [width, height] });
    const buttons = page
      .getByRole("toolbar", { name: "Einfügen" })
      .getByRole("button")
      .elements();
    const boxes = buttons.map((one) => one.getBoundingClientRect());
    expect(new Set(boxes.map(({ width }) => Math.round(width))).size).toBe(1);
    expect(new Set(boxes.map(({ top }) => top)).size).toBe(rows);
    buttons.forEach((one, i) => {
      const words = document.createRange();
      words.selectNodeContents(one);
      const { left, right } = words.getBoundingClientRect();
      expect(left).toBeGreaterThanOrEqual(boxes[i].left);
      expect(right).toBeLessThanOrEqual(boxes[i].right);
    });
  },
);

it("the text has no handle to drag", async () => {
  await openNotes("");
  expect(getComputedStyle(area()).resize).toBe("none");
});
