import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import {
  addressIn,
  asksForClass,
  type Edit,
  edited,
  hasRoom,
  insertLine,
  insertLink,
  insertMention,
  MOST,
  offeredWords,
  typedAt,
  webLink,
} from "./insert";
import { linesOf } from "./read";

interface Given {
  text: string;
  from?: number;
  to?: number;
  insert: "task" | "heading" | "class" | "link";
  link?: string;
  typed?: boolean;
  address?: string;
  words?: string;
}
interface Expected {
  text?: string;
  caret?: number;
  offered?: string;
  refused?: boolean;
}

const { cases } = reference<Given, Expected>("notes-insert");

const placeOf = ({ text, from, to, typed }: Given) => {
  if (from === undefined || to === undefined) return null;
  return typed ? typedAt(text, from) : { from, to };
};

function editOf(given: Given): Edit | undefined {
  const { text, insert } = given;
  const place = placeOf(given);
  if (insert === "task" || insert === "heading")
    return insertLine(text, insert, place);
  if (insert === "class") return insertLink(text, given.link!, place);
  const address = addressIn(given.address!);
  if (!address) return;
  const words = given.words ?? offeredWords(text, place);
  return insertLink(text, webLink(address, words), place);
}

describe("inserting", () => {
  it.each(cases)("$name", ({ given, expected }) => {
    const { text, insert } = given;
    const edit = editOf(given);
    expect({
      ...(insert === "link" && {
        offered: offeredWords(text, placeOf(given)),
      }),
      ...(edit
        ? { text: edited(text, edit), caret: edit.caret }
        : { refused: true }),
    }).toEqual(expected);
  });

  it("can be taken back", () => {
    for (const { given } of cases) {
      const edit = editOf(given);
      if (!edit) continue;
      const { from, to, text } = edit;
      const undo = {
        from,
        to: from + text.length,
        text: given.text.slice(from, to),
        caret: to,
      };
      expect(edited(edited(given.text, edit), undo)).toBe(given.text);
    }
  });

  it("writes web links that are read as one", () => {
    const words = ["", "a", "a [b]", "@[MA3]", "- [ ] x", "(", "www.b.de"];
    const addresses = ["a.de", "a.de/x)", "a.de/(x", "a.de/x,", "a.de/]x["];
    for (const typed of addresses)
      for (const word of words) {
        const address = addressIn(typed)!;
        const [{ pieces }] = linesOf(webLink(address, word));
        expect(pieces).toHaveLength(1);
        expect(pieces[0]).toMatchObject({ kind: "web" });
        expect(decodeURI((pieces[0] as { address: string }).address)).toBe(
          decodeURI(address),
        );
      }
  });

  it("writes a web link as one also if its address holds what a link to a class looks like", () => {
    const address = addressIn("https://a.de/@[b]/c")!;
    for (const words of ["", "Folien"]) {
      const [{ pieces }] = linesOf(webLink(address, words));
      expect(pieces).toHaveLength(1);
      expect(pieces[0]).toMatchObject({ kind: "web" });
    }
  });

  it("writes an address that does not go on into the text behind it", () => {
    const address = "https://a.de/x";
    for (const behind of [":Kapitel 3", ",morgen", ".zwei"]) {
      const text = `Folien${behind}`;
      const edit = insertLink(text, webLink(address, ""), { from: 6, to: 6 });
      const [{ pieces }] = linesOf(edited(text, edit));
      expect(pieces).toContainEqual(
        expect.objectContaining({ kind: "web", address }),
      );
    }
  });

  it("stops at the longest notes there may be", () => {
    const text = "a".repeat(MOST - 7);
    expect(hasRoom(text, insertLine(text, "task", null))).toBe(true);
    expect(hasRoom(`${text}a`, insertLine(`${text}a`, "task", null))).toBe(
      false,
    );
  });

  it("lets notes that are too long get shorter", () => {
    const text = "a".repeat(MOST + 7);
    expect(hasRoom(text, { from: 0, to: 9, text: "b", caret: 1 })).toBe(true);
  });
});

const typing = reference<
  { before: string; after: string; caret: number; inputType: string },
  boolean
>("notes-at");

describe("an @ asks for a class", () => {
  it.each(typing.cases)("$name", ({ given, expected }) => {
    const { before, after, caret } = given;
    expect(asksForClass(given, before, after, caret)).toBe(expected);
  });

  it("not where an extension of the browser wrote it, whose event says nothing of it", () => {
    expect(asksForClass({}, "", "@", 1)).toBe(false);
  });
});

it("a mention is a task of its own at the end, with the caret behind the link", () => {
  const mentioned = (text: string) =>
    edited(text, insertMention(text, "@[MA3]"));
  expect(mentioned("")).toBe("- [ ] @[MA3] ");
  expect(mentioned("a")).toBe("a\n- [ ] @[MA3] ");
  expect(mentioned("a\n ")).toBe("a\n- [ ] @[MA3] ");
  expect(insertMention("a", "@[MA3]").caret).toBe(mentioned("a").length);
});
