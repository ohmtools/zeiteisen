import { describe, expect, it } from "vitest";
import {
  changedRange,
  insertInline,
  insertLine,
  insertLink,
  linkHref,
  linkRange,
  movedRange,
  movedSelection,
  notesFromFile,
  notesLines,
  opensMention,
  toggleTask,
  typesMention,
} from "@/lib/notes";

function rebuiltWithCheckedStarts(text: string): string {
  return notesLines(text)
    .flatMap((line) => line.pieces)
    .map((piece) => {
      expect(text.slice(piece.start, piece.start + piece.text.length)).toBe(piece.text);
      return piece.text;
    })
    .join("|");
}

describe("notesLines", () => {
  it("cuts lines, empty ones included, with their offsets", () => {
    const lines = notesLines("a\n\nbc");
    expect(lines.map((line) => line.start)).toEqual([0, 2, 3]);
    expect(lines[1].pieces).toEqual([]);
    expect(rebuiltWithCheckedStarts("a\n\nbc")).toBe("a|bc");
  });

  it("finds http(s) and www links and trims the sentence around them", () => {
    const text = "See https://example.org/a. Or (www.th-nuernberg.de), ok?";
    const links = notesLines(text)[0].pieces.filter((piece) => piece.kind === "link");
    expect(links.map((link) => [link.text, link.kind === "link" && link.href])).toEqual([
      ["https://example.org/a", "https://example.org/a"],
      ["www.th-nuernberg.de", "https://www.th-nuernberg.de/"],
    ]);
    expect(rebuiltWithCheckedStarts(text)).toBe(
      "See |https://example.org/a|. Or (|www.th-nuernberg.de|), ok?",
    );
  });

  it("keeps brackets the link opens itself", () => {
    const [piece] = notesLines("https://de.wikipedia.org/wiki/A_(B)")[0].pieces;
    expect(piece.text).toBe("https://de.wikipedia.org/wiki/A_(B)");
    expect(rebuiltWithCheckedStarts("(https://a.de/x_(b)).")).toBe("(|https://a.de/x_(b)|).");
    expect(rebuiltWithCheckedStarts("https://a.de/x[1]]")).toBe("https://a.de/x[1]|]");
  });

  it("ends a link before a closing quote or an ellipsis", () => {
    expect(rebuiltWithCheckedStarts("„https://a.de/x“, ‚www.b.de‘.")).toBe(
      "„|https://a.de/x|“, ‚|www.b.de|‘.",
    );
    expect(rebuiltWithCheckedStarts("»https://a.de« ‹https://a.de› https://a.de/x…")).toBe(
      "»|https://a.de|« ‹|https://a.de|› |https://a.de/x|…",
    );
  });

  it("shows a link's own text alone, at its offset", () => {
    const text =
      "See [the plan](https://example.org/a?b=1). And [wiki](https://de.wikipedia.org/wiki/A_(B))";
    const links = notesLines(text)[0].pieces.filter((piece) => piece.kind === "link");
    expect(links.map((link) => [link.text, link.kind === "link" && link.href])).toEqual([
      ["the plan", "https://example.org/a?b=1"],
      ["wiki", "https://de.wikipedia.org/wiki/A_(B)"],
    ]);
    expect(rebuiltWithCheckedStarts(text)).toBe("See |the plan|. And |wiki");
  });

  it("knows where a link ends in the text", () => {
    const text = "See [the plan](https://a.de/x), www.b.de.";
    const ends = notesLines(text)[0].pieces.flatMap((piece) =>
      piece.kind === "link" ? [text.slice(0, piece.end)] : [],
    );
    expect(ends).toEqual([
      "See [the plan](https://a.de/x)",
      "See [the plan](https://a.de/x), www.b.de",
    ]);
  });

  it("starts a link's text after the last bracket before it", () => {
    expect(rebuiltWithCheckedStarts("[[x](https://a.de)]")).toBe("[|x|]");
    expect(rebuiltWithCheckedStarts("[1] see [a [b](https://a.de)")).toBe("[1] see [a |b");
  });

  it("leaves a named link to another scheme, or without text, as typed", () => {
    const [line] = notesLines("[x](javascript:alert(1)) [ ](https://a.de) [y](www.b.de)");
    expect(line.pieces.map((piece) => [piece.kind, piece.text])).toEqual([
      ["text", "[x](javascript:alert(1)) [ ]("],
      ["link", "https://a.de"],
      ["text", ") "],
      ["link", "y"],
    ]);
  });

  it("leaves other schemes as text", () => {
    const pieces = notesLines("javascript:alert(1) file:///etc/passwd")[0].pieces;
    expect(pieces.every((piece) => piece.kind === "text")).toBe(true);
  });

  it("reads task lines, indented ones too, and points at the box", () => {
    const text = "- [ ] lab coat\n  * [x] register https://example.org\n-[ ] not a task";
    const [open, done, plain] = notesLines(text);
    expect(open.task).toEqual({ done: false, at: 3 });
    expect(open.pieces).toEqual([{ kind: "text", start: 6, text: "lab coat" }]);
    expect(done.indent).toBe("  ");
    expect(done.task?.done).toBe(true);
    expect(text[done.task!.at]).toBe("x");
    expect(done.pieces.map((piece) => piece.kind)).toEqual(["text", "link"]);
    expect(plain.task).toBeNull();
  });
});

describe("headings and links to a Termin", () => {
  it("reads # lines as headings, without the marks", () => {
    const [h1, h3, plain, empty] = notesLines("# Exams\n### Lab\n#nope\n# ");
    expect(h1.heading).toBe(true);
    expect(h1.pieces).toEqual([{ kind: "text", start: 2, text: "Exams" }]);
    expect(h3.heading).toBe(true);
    expect(plain.heading).toBe(false);
    expect(empty.heading).toBe(true);
    expect(empty.pieces).toEqual([]);
  });

  it("finds links to a Termin among text and web links", () => {
    const text = "- [ ] Sheet 3 @[2026-10-26 09:45 MA3 Ue 1.1], see www.th-nuernberg.de";
    const [line] = notesLines(text);
    expect(line.pieces.map((piece) => piece.kind)).toEqual(["text", "mention", "text", "link"]);
    const mention = line.pieces[1];
    expect(mention).toMatchObject({
      kind: "mention",
      days: ["2026-10-26"],
      time: "09:45",
      label: "MA3 Ue 1.1",
    });
    expect(rebuiltWithCheckedStarts(text)).toBe(
      "Sheet 3 |@[2026-10-26 09:45 MA3 Ue 1.1]|, see |www.th-nuernberg.de",
    );
  });

  it("starts a link at the last @[ before its bracket, a stray one stays text", () => {
    const [line] = notesLines("see @[ or @[MA3 Ue 1.1]");
    expect(line.pieces.map((piece) => [piece.kind, piece.text])).toEqual([
      ["text", "see @[ or "],
      ["mention", "@[MA3 Ue 1.1]"],
    ]);
  });

  it("leaves anything else in brackets as text", () => {
    const [line] = notesLines(
      "@[2026-10-26 08:00] @[26.10. 08:00 x] @[2026-10-26- 2026-10-27- x] @[08:00 x] @[the slides 2026-10-26]",
    );
    expect(line.pieces.map((piece) => piece.kind)).toEqual(["text"]);
  });

  it("leaves a link with a day that does not exist as text", () => {
    const [none, one] = notesLines(
      "@[2026-11-31 08:00 x SU] @[2026-02-30+ x] @[2026-13-01- x]\n@[2026-11-30 08:00 x SU]",
    );
    expect(none.pieces.map((piece) => piece.kind)).toEqual(["text"]);
    expect(one.pieces.map((piece) => piece.kind)).toEqual(["mention"]);
  });
});

describe("insertLine", () => {
  it("uses the empty line the caret is on", () => {
    expect(insertLine("a\n\nb", 2, "- [ ] ")).toEqual({ text: "a\n- [ ] \nb", caret: 8 });
    expect(insertLine("", 0, "# ")).toEqual({ text: "# ", caret: 2 });
  });

  it("takes a line break right at the start for the end of the first line", () => {
    expect(insertLine("\nab", 0, "# ")).toEqual({ text: "# \nab", caret: 2 });
  });

  it("adds a line after the caret's line", () => {
    expect(insertLine("ab\ncd", 1, "- [ ] ")).toEqual({ text: "ab\n- [ ] \ncd", caret: 9 });
    expect(insertLine("ab", 2, "# ")).toEqual({ text: "ab\n# ", caret: 5 });
  });
});

describe("insertInline", () => {
  it("replaces the typed @, spaced from the words around it", () => {
    expect(insertInline("Exam @", 5, "@[x]", 1)).toEqual({ text: "Exam @[x] ", caret: 10 });
    expect(insertInline("Exam @ ok", 5, "@[x]", 1)).toEqual({ text: "Exam @[x] ok", caret: 9 });
  });

  it("puts a space before it after a word", () => {
    expect(insertInline("Exam", 4, "@[x]")).toEqual({ text: "Exam @[x] ", caret: 10 });
    expect(insertInline("(", 1, "@[x]")).toEqual({ text: "(@[x] ", caret: 6 });
  });
});

describe("movedRange", () => {
  const moved = (before: string, after: string, from: number, to = from) => {
    const range = movedRange(before, after, { from, to });
    return range && `${after.slice(0, range.from)}<${after.slice(range.from, range.to)}>`;
  };

  it("follows its text when something else changes before or behind it", () => {
    expect(moved("first words\nlast", "X\nfirst words\nlast", 6, 11)).toBe("X\nfirst <words>");
    expect(moved("first words\nlast", "words\nlast", 6, 11)).toBe("<words>");
    expect(moved("first words\nlast", "first words\nlast\nX", 6, 11)).toBe("first <words>");
    expect(moved("first words", "first words\nX", 11)).toBe("first words<>");
    expect(moved("a", "a", 1)).toBe("a<>");
  });

  it("stays with its task when another one comes or goes above it", () => {
    const [one, two] = ["- [ ] b", "- [ ] x\n- [ ] b"];
    expect(moved(one, two, 0, 7)).toBe("- [ ] x\n<- [ ] b>");
    expect(moved(one, two, 6)).toBe("- [ ] x\n- [ ] <>");
    expect(moved(one, two, 0)).toBe("- [ ] x\n<>");
    expect(moved(two, one, 8, 15)).toBe("<- [ ] b>");
    expect(moved(two, one, 14)).toBe("- [ ] <>");
  });

  it("is lost when its own text changed, never put over another", () => {
    expect(moved("first words", "first other", 6, 11)).toBeNull();
    expect(moved("first words", "", 6, 11)).toBeNull();
    expect(moved("first words", "first big words here", 0, 11)).toBeNull();
    expect(moved("a @ b", "a b", 2, 3)).toBeNull();
  });

  it("follows its own line between two changes made at once", () => {
    const [before, after] = ["08:00\nmy words\n\n08:00", "09:45\nmy words\n\n09:45"];
    expect(moved(before, after, 9, 14)).toBe("09:45\nmy <words>");
    expect(moved(before, after, 15)).toBe("09:45\nmy words\n<>");
    expect(moved(before, "09:45\nx\nmy words\n09:45", 9, 14)).toBe("09:45\nx\nmy <words>");
    expect(moved(before, "09:45\nmy other words\n\n09:45", 9, 14)).toBeNull();
    expect(moved(before, after, 0, 14)).toBeNull();
  });
});

describe("movedSelection", () => {
  it("stays at its text when another tab writes above or below", () => {
    expect(movedSelection("one\ntwo", "one\ntwo\nthree", { from: 2, to: 2 })).toEqual({
      from: 2,
      to: 2,
    });
    expect(movedSelection("one\ntwo", "zero\none\ntwo", { from: 4, to: 7 })).toEqual({
      from: 9,
      to: 12,
    });
  });

  it("collapses to where the text changed when its own is gone, not to the end", () => {
    expect(movedSelection("one\ntwo", "one", { from: 5, to: 5 })).toEqual({ from: 3, to: 3 });
    expect(movedSelection("one two three", "one 2 three", { from: 4, to: 7 })).toEqual({
      from: 4,
      to: 4,
    });
  });

  it("goes to the start of the next line when its own is deleted, never into that line", () => {
    const rest = "@[2026-10-19 09:45 MA3 SU]\nlast";
    const before = `one\n@[2026-10-19 08:00 MA3 SU]\n${rest}`;
    for (const at of [4, 12, 18, 30])
      expect(movedSelection(before, `one\n${rest}`, { from: at, to: at })).toEqual({
        from: 4,
        to: 4,
      });
    expect(movedSelection("one\ntwo\nthree", "one\nthree", { from: 5, to: 5 })).toEqual({
      from: 4,
      to: 4,
    });
  });

  it("stays at its text between two links that another tab moves at once", () => {
    const link = (day: number, time: string) => `@[2026-10-${day} ${time} MA3 SU]`;
    const between = (time: string, own: string) =>
      `a ${link(19, time)}${own}${link(26, time)} b @[2026-11-02 ${time}`;
    for (const own of ["\nmy words\n", " my words ", "\n- [ ] my words "]) {
      const [before, after] = [between("08:00", own), between("9:45", own)];
      const from = before.indexOf("words");
      const kept = movedSelection(before, after, { from, to: from + 5 });
      expect(kept).toEqual({ from: from - 1, to: from + 4 });
      expect(movedSelection(before, after, { from, to: from })).toEqual({
        from: from - 1,
        to: from - 1,
      });
    }
  });

  it("stays in its own link when others move with it", () => {
    const [before, after] = ["a 08:00\nb 08:00\nc 08:00", "a 09:45\nb 09:45\nc 09:45"];
    expect(movedSelection(before, after, { from: 12, to: 12 })).toEqual({ from: 11, to: 11 });
  });
});

describe("insertLink", () => {
  it("puts a named link at the caret, spaced from the words around it", () => {
    expect(insertLink("See", 3, 3, "the plan", "example.org")).toEqual({
      text: "See [the plan](https://example.org/) ",
      caret: 37,
    });
    expect(insertLink("", 0, 0, "", "https://a.de/x")).toEqual({
      text: "https://a.de/x ",
      caret: 15,
    });
  });

  it("replaces the selection, no space before a sentence's mark", () => {
    expect(insertLink("See plan.", 4, 8, "plan", "https://a.de")).toEqual({
      text: "See [plan](https://a.de/).",
      caret: 25,
    });
  });

  it("leaves the space around the selection, a line break above all", () => {
    const { text, caret } = insertLink("plan\n- [ ] b", 0, 5, "plan\n", "a.de")!;
    expect(text).toBe("[plan](https://a.de/)\n- [ ] b");
    expect(caret).toBe(21);
    expect(insertLink("foo bar", 0, 4, "foo ", "a.de")!.text).toBe("[foo](https://a.de/) bar");
    expect(insertLink("a\nb", 1, 2, "\n", "a.de")!.text).toBe("a https://a.de/\nb");
  });

  it("gives an address its own text where the view would cut its end off", () => {
    for (const url of ["https://a.de/U.S.", "https://a.de/x;", "https://a.de/x]"]) {
      const { text } = insertLink("", 0, 0, "", url)!;
      expect(notesLines(text)[0].pieces[0]).toMatchObject({ kind: "link", href: url });
    }
    expect(insertLink("", 0, 0, "", "https://a.de/U.S.")!.text).toBe(
      "[https://a.de/U.S.](https://a.de/U.S.) ",
    );
  });

  it("keeps brackets from ending it early", () => {
    const { text } = insertLink("", 0, 0, "a [b]", "https://w.org/A_(B)")!;
    expect(text).toBe("[a (b)](https://w.org/A_%28B%29) ");
    expect(notesLines(text)[0].pieces[0]).toMatchObject({ kind: "link", text: "a (b)" });
  });

  it("keeps the mark of a task or heading whose whole line is selected", () => {
    const task = "- [ ] read\nend";
    expect(linkRange(task, 0, 11)).toEqual({ from: 6, to: 11 });
    expect(insertLink(task, 0, 11, "read", "a.de")!.text).toBe("- [ ] [read](https://a.de/)\nend");
    expect(insertLink("a\n  * [x] b", 2, 11, "b", "a.de")!.text).toBe(
      "a\n  * [x] [b](https://a.de/) ",
    );
    expect(insertLink("## Exam", 0, 7, "Exam", "a.de")!.text).toBe("## [Exam](https://a.de/) ");
    expect(insertLink("- [ ] ", 0, 6, "b", "a.de")!.text).toBe("- [ ] [b](https://a.de/) ");
    expect(linkRange("\n- [ ] a", 0, 0)).toEqual({ from: 0, to: 0 });
    expect(linkRange("- [ ] a b", 8, 9)).toEqual({ from: 8, to: 9 });
  });

  it("keeps the mark, too, when the selection starts at the end of the line before", () => {
    const task = "a\n- [ ] b\nc";
    expect(linkRange(task, 1, 9)).toEqual({ from: 8, to: 9 });
    expect(insertLink(task, 1, 9, "b", "a.de")!.text).toBe("a\n- [ ] [b](https://a.de/)\nc");
    expect(insertLink("a \n\n# b", 1, 7, "b", "a.de")!.text).toBe("a \n\n# [b](https://a.de/) ");
    expect(linkRange(task, 1, 2)).toEqual({ from: 1, to: 2 });
  });

  it("refuses anything but an http(s) address", () => {
    expect(insertLink("", 0, 0, "x", "javascript:alert(1)")).toBeNull();
    expect(linkHref("ftp://a.de")).toBeNull();
    expect(linkHref("a b.de")).toBeNull();
    expect(linkHref("nothost")).toBeNull();
    expect(linkHref(" www.th-nuernberg.de ")).toBe("https://www.th-nuernberg.de/");
    expect(linkHref("http://localhost:5173/x")).toBe("http://localhost:5173/x");
  });
});

it("linkHref takes a colon before digits for a port, not a scheme", () => {
  expect(linkHref("example.com:8080/x")).toBe("https://example.com:8080/x");
});

it("linkHref refuses an e-mail address, not every address with an @", () => {
  expect(linkHref("max@example.org")).toBeNull();
  expect(linkHref("mailto:max@example.org")).toBeNull();
  for (const [typed, href] of [
    ["https://user@example.org/", "https://user@example.org/"],
    ["https://user@example.org", "https://user@example.org/"],
    ["user@example.org:8080", "https://user@example.org:8080/"],
    ["user@example.org/x", "https://user@example.org/x"],
    ["example.org/@name", "https://example.org/@name"],
  ]) {
    expect(linkHref(typed)).toBe(href);
  }
});

describe("changedRange", () => {
  const rebuilt = (before: string, after: string) => {
    const { from, to, inserted } = changedRange(before, after);
    expect(before.slice(0, from) + inserted + before.slice(to)).toBe(after);
    return { from, to, inserted };
  };

  it("names only what an insert puts into the text", () => {
    expect(rebuilt("a\nb", insertLine("a\nb", 0, "- [ ] ").text)).toEqual({
      from: 2,
      to: 2,
      inserted: "- [ ] \n",
    });
    expect(rebuilt("see foo.", insertLink("see foo.", 4, 7, "foo", "a.de")!.text)).toEqual({
      from: 4,
      to: 7,
      inserted: "[foo](https://a.de/)",
    });
    expect(rebuilt("@", insertInline("@", 0, "@[MA3 SU]", 1).text)).toEqual({
      from: 1,
      to: 1,
      inserted: "[MA3 SU] ",
    });
  });

  it("does not count a repeated character twice", () => {
    expect(rebuilt("aa", "aaa")).toEqual({ from: 2, to: 2, inserted: "a" });
    expect(rebuilt("aaa", "aa")).toEqual({ from: 2, to: 3, inserted: "" });
  });
});

describe("opensMention", () => {
  it("opens at a line start, after a space or a bracket only", () => {
    expect(opensMention("@", 0)).toBe(true);
    expect(opensMention("a\n@", 2)).toBe(true);
    expect(opensMention("Exam @", 5)).toBe(true);
    expect(opensMention("(@", 1)).toBe(true);
    expect(opensMention("name@th.de", 4)).toBe(false);
    expect(opensMention("a b", 1)).toBe(false);
  });
});

describe("typesMention", () => {
  const typed = { inputType: "insertText", data: "@" };

  it("takes an @ typed at the caret or over marked text of any length", () => {
    expect(typesMention("foo  baz", "foo @ baz", 4, typed)).toBe(true);
    expect(typesMention("foo b baz", "foo @ baz", 4, typed)).toBe(true);
    expect(typesMention("foo bar baz", "foo @ baz", 4, typed)).toBe(true);
    expect(typesMention("foo @bar baz", "foo @ baz", 4, typed)).toBe(true);
  });

  it("takes an @ a phone's keyboard composes", () => {
    const composed = { inputType: "insertCompositionText", data: "@" };
    expect(typesMention("foo ", "foo @", 4, composed)).toBe(true);
  });

  it("leaves an @ alone that only stays or comes back", () => {
    const deleted = { inputType: "deleteContentBackward", data: null };
    const undone = { inputType: "historyRedo", data: null };
    expect(typesMention("foo @x", "foo @", 4, deleted)).toBe(false);
    expect(typesMention("foo @bar", "foo @", 4, deleted)).toBe(false);
    expect(typesMention("foo ", "foo @", 4, undone)).toBe(false);
    expect(typesMention("foo bar", "foo @", 4, undone)).toBe(false);
  });
});

describe("toggleTask", () => {
  it("ticks and unticks one box", () => {
    const text = "- [ ] a\n- [X] b";
    const [a, b] = notesLines(text);
    expect(toggleTask(text, a.task!.at)).toBe("- [x] a\n- [X] b");
    expect(toggleTask(text, b.task!.at)).toBe("- [ ] a\n- [ ] b");
  });

  it("leaves the text alone when no box sits there", () => {
    expect(toggleTask("- [ ] a", 0)).toBe("- [ ] a");
  });
});

describe("notesFromFile", () => {
  const bytes = (text: string) => new TextEncoder().encode(text);

  it("reads UTF-8 without its byte order mark, line ends as \\n", () => {
    expect(notesFromFile(bytes("﻿ä\r\nb\rc\n"), 100)).toEqual({ text: "ä\nb\nc\n" });
  });

  it("refuses what is not text", () => {
    expect(notesFromFile(new Uint8Array([0xff, 0xfe, 0x41]), 100)).toEqual({ error: "encoding" });
    expect(notesFromFile(bytes("a\0b"), 100)).toEqual({ error: "encoding" });
  });

  it("refuses notes over the limit, counted after the line ends", () => {
    expect(notesFromFile(bytes("ab\r\n"), 3)).toEqual({ text: "ab\n" });
    expect(notesFromFile(bytes("abcd"), 3)).toEqual({ error: "length" });
  });
});
