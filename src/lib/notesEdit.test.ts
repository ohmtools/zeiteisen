import { describe, expect, it } from "vitest";
import { getLocale, m } from "@/i18n";
import {
  lengthText,
  lineEnd,
  movedLinkTarget,
  movedTarget,
  textToLink,
  withLink,
  withReplaced,
  withToken,
  type Target,
} from "@/lib/notesEdit";
import { MAX_NOTES_LENGTH } from "@/lib/primitives/storage";

const TOKEN = "@[MA3]";

describe("the place of an open picker", () => {
  const notes = "Sheet 3 @\nExam";
  const target: Target = { at: 8, replace: 1, notes };

  it("moves along with its line as another tab writes", () => {
    const next = `New\n${notes}`;
    expect(movedTarget(target, next)).toEqual({ at: 12, replace: 1, notes: next });
  });

  it("becomes the end once its line has changed", () => {
    expect(movedTarget(target, "Exam")).toEqual({ at: null, replace: 0, notes: "Exam" });
  });

  it("stays the same object while nothing changes", () => {
    expect(movedTarget(target, notes)).toBe(target);
    const atTheEnd = { at: null, replace: 0, notes };
    expect(movedTarget(atTheEnd, "Exam")).toBe(atTheEnd);
  });
});

describe("the text a link is made of", () => {
  const notes = "- [ ] Sheet 3";
  const target = { from: 0, to: notes.length, notes };

  it("is what was marked, without the task's box", () => {
    expect(textToLink(notes, target)).toBe("Sheet 3");
    expect(textToLink(notes, null)).toBe("");
  });

  it("moves along, or is lost, with its line", () => {
    const next = `New\n${notes}`;
    expect(movedLinkTarget(target, next)).toEqual({ from: 4, to: next.length, notes: next });
    expect(movedLinkTarget(target, "")).toBeNull();
    expect(movedLinkTarget(target, notes)).toBe(target);
    expect(movedLinkTarget(null, notes)).toBeNull();
  });

  it("becomes the link where it stands, else a line of its own", () => {
    expect(withLink(notes, target, "Sheet 3", "example.org")?.text).toBe(
      "- [ ] [Sheet 3](https://example.org/) ",
    );
    expect(withLink("Exam", null, "", "example.org")?.text).toBe("Exam\nhttps://example.org/ ");
    expect(withLink(notes, target, "Sheet 3", "no address")).toBeNull();
  });
});

describe("withToken", () => {
  it("takes the place of the “@” that opened the picker", () => {
    const notes = "Sheet 3 @";
    const text = `Sheet 3 ${TOKEN} `;
    expect(withToken(notes, { at: 8, replace: 1, notes }, TOKEN)).toEqual({
      text,
      caret: text.length,
    });
  });

  it("takes nothing away that is no “@” any more", () => {
    const notes = "Sheet 3";
    expect(withToken(notes, { at: 6, replace: 1, notes }, TOKEN).text).toBe(`Sheet ${TOKEN} 3`);
  });

  it("starts a line at the end without a caret", () => {
    const atTheEnd = { at: null, replace: 0, notes: "Exam" };
    expect(withToken("Exam", atTheEnd, TOKEN).text).toBe(`Exam\n${TOKEN} `);
    expect(withToken("Exam", null, TOKEN).text).toBe(`Exam\n${TOKEN} `);
  });
});

it("a chip's text is replaced alone", () => {
  expect(withReplaced(`See ${TOKEN}!`, 4, TOKEN.length, "MA3")).toBe("See MA3!");
});

it("a line ends before its line break, the last one with the text", () => {
  expect(lineEnd("Sheet\nExam", 0)).toBe(5);
  expect(lineEnd("Sheet\nExam", 6)).toBe(10);
});

it("the length is shown near the limit only", () => {
  const max = new Intl.NumberFormat(getLocale()).format(MAX_NOTES_LENGTH);
  expect(lengthText(MAX_NOTES_LENGTH * 0.9 - 1)).toBeNull();
  const count = new Intl.NumberFormat(getLocale()).format(MAX_NOTES_LENGTH - 1);
  expect(lengthText(MAX_NOTES_LENGTH - 1)).toBe(m.notes_count({ count, max }));
  expect(lengthText(MAX_NOTES_LENGTH)).toBe(m.notes_full({ max }));
});
