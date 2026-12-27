import type { Range } from "./moves";
import { linesOf, markOf } from "./read";

/** In UTF-16 units. Longer notes from the storage are read all the same. */
export const MOST = 1_000_000;

/** `text` takes the place of the range, so that the browser can undo it like typing. */
export interface Edit extends Range {
  text: string;
  /** Afterwards */
  caret: number;
}

const edit = (range: Range, text: string): Edit => ({
  ...range,
  text,
  caret: range.from + text.length,
});

export const edited = (
  text: string,
  { from, to, text: put }: Omit<Edit, "caret">,
) => text.slice(0, from) + put + text.slice(to);

/** Whether the notes may get so long */
export const hasRoom = (text: string, { from, to, text: put }: Edit) =>
  put.length <= to - from || text.length + put.length - (to - from) <= MOST;

function lineAt(text: string, place: number): Range {
  const to = text.indexOf("\n", place);
  return {
    from: place === 0 ? 0 : text.lastIndexOf("\n", place - 1) + 1,
    to: to < 0 ? text.length : to,
  };
}

const isBlank = (text: string) => !text.trim();

const MARKS = { task: "- [ ] ", heading: "# " };

/** A new line behind the one of the caret, or that line itself if nothing stands in it; without a caret at the end */
export function insertLine(
  text: string,
  kind: keyof typeof MARKS,
  marked: Range | null,
): Edit {
  const line = lineAt(text, marked?.from ?? text.length);
  return isBlank(text.slice(line.from, line.to))
    ? edit(line, MARKS[kind])
    : edit({ from: line.to, to: line.to }, `\n${MARKS[kind]}`);
}

/** A task of its own at the end, about a class: the caret stands behind the link. */
export function insertMention(text: string, link: string): Edit {
  const task = insertLine(text, "task", null);
  return edit(task, `${task.text}${link} `);
}

/** The `@` that opened the picker, as long as it is there */
export const typedAt = (text: string, from: number): Range => ({
  from,
  to: text[from] === "@" ? from + 1 : from,
});

/** What a link takes the place of: neither spaces at the ends nor the mark of a task or heading */
function replacedBy(text: string, { from, to }: Range): Range {
  const behindSpaces = (place: number) => {
    const rest = text.slice(place, to);
    return isBlank(rest)
      ? place
      : place + rest.length - rest.trimStart().length;
  };
  let start = behindSpaces(from);
  const line = lineAt(text, start);
  const mark = line.from + markOf(text.slice(line.from, line.to));
  if (start < mark) start = behindSpaces(mark);
  return { from: start, to: start + text.slice(start, to).trimEnd().length };
}

/** The words for a web link that are marked, with the spaces behind them */
export const offeredWords = (text: string, marked: Range | null) =>
  marked ? text.slice(replacedBy(text, marked).from, marked.to) : "";

/** A link in its line with the spaces it needs; without a caret on a line of its own at the end */
export function insertLink(
  text: string,
  link: string,
  marked: Range | null,
): Edit {
  if (!marked) {
    const end = { from: text.length, to: text.length };
    const last = lineAt(text, text.length);
    const isOwnLine = isBlank(text.slice(last.from));
    return edit(end, `${isOwnLine ? "" : "\n"}${link} `);
  }
  const range = replacedBy(text, marked);
  const before = /(^|[\s(])$/.test(text.slice(0, range.from).slice(-1));
  const [word] = /^\S*/.exec(text.slice(range.to))!;
  const isApart =
    range.to < text.length &&
    /^([.,;:!?)\]]|$)/.test(word) &&
    // An address alone may go on behind the mark.
    linesOf(link + word)[0].pieces[0].to === link.length;
  return edit(range, `${before ? "" : " "}${link}${isApart ? "" : " "}`);
}

/** What somebody typed as an address, as the browser writes it: `undefined` if it is none of the web */
export function addressIn(typed: string): string | undefined {
  const address = typed.trim();
  const isMail = /^[^/@]+@[^/@:]+$/.test(address);
  if (!address || /\s/.test(address) || isMail) return;
  const full = /^https?:\/\//i.test(address) ? address : `https://${address}`;
  if (!URL.canParse(full)) return;
  const { hostname, href } = new URL(full);
  return hostname.includes(".") || hostname === "localhost" ? href : undefined;
}

const inWords = (text: string) =>
  text.replace(/\s+/g, " ").trim().replaceAll("[", "(").replaceAll("]", ")");

/** [format] `[words](address)`, without words the address alone if reading does not cut it */
export function webLink(url: string, words: string) {
  // A link to a class would be read in the middle of it.
  const address = url.replaceAll("@[", "@%5B");
  const shown = inWords(words);
  if (!shown) {
    const [{ pieces }] = linesOf(address);
    if (pieces.length === 1 && pieces[0].kind === "web") return address;
  }
  const inBrackets = address.replaceAll("(", "%28").replaceAll(")", "%29");
  return `[${shown || inWords(address)}](${inBrackets})`;
}

/** Whether an `@` was typed that asks for a class: at the start of a line, behind a space or `(` */
export function asksForClass(
  { inputType }: { inputType?: string },
  before: string,
  after: string,
  caret: number,
) {
  const start = after.slice(0, caret - 1);
  return (
    !!inputType?.startsWith("insert") &&
    after[caret - 1] === "@" &&
    /(^|[\s(])$/.test(start.slice(-1)) &&
    // Pasted with more in front of it, it asks for nothing.
    before.startsWith(start)
  );
}
