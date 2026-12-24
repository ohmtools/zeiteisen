import { isIsoDate, Kind } from "@/lib/primitives/subject";

export type NotesPiece =
  | { kind: "text"; start: number; text: string }
  | { kind: "link"; start: number; end: number; text: string; href: string }
  | ({ kind: "mention"; start: number; text: string } & MentionFields);

export type MentionFields = {
  label: string;
  days: string[];
  from: string | null;
  until: string | null;
  time: string | null;
};

export type NotesLine = {
  start: number;
  task: { done: boolean; at: number } | null;
  heading: boolean;
  indent: string;
  pieces: NotesPiece[];
};

const TASK = /^(\s*)[-*] \[([ xX])\] /;

const HEADING = /^#{1,3} /;

const MENTION = /@\[((?:(?!@\[)[^\]\n])+)\]/g;
export const DATE = /^(\d{4}-\d{2}-\d{2})([+-])?$/;
export const TIME = /^(\d{1,2}):(\d{2})$/;
const GROUP = /^\d+\.\d+$/;

const KINDS = new Map<string, Kind>(Object.values(Kind).map((kind) => [kind.toLowerCase(), kind]));

function kindsOf(word: string): Kind[] | null {
  const kinds = word.split(",").map((one) => KINDS.get(one.toLowerCase()));
  return kinds.every((kind) => kind !== undefined) ? kinds : null;
}

export type LabelParts = { name: string; kinds: Kind[] | null; group: string | null };

export function labelParts(label: string): LabelParts | null {
  let kinds: Kind[] | null = null;
  let group: string | null = null;
  const name: string[] = [];
  for (const word of label.trim().split(/\s+/)) {
    const named = kindsOf(word);
    if (GROUP.test(word)) {
      if (group !== null) return null;
      group = word;
    } else if (named) {
      kinds = [...(kinds ?? []), ...named.filter((kind) => !kinds?.includes(kind))];
    } else if (word !== "") {
      name.push(word);
    }
  }
  if (name.length === 0) return fromEnd(label);
  if (kinds === null && name.length > 1) return null;
  return { name: name.join(" "), kinds, group };
}

function fromEnd(label: string): LabelParts | null {
  const words = label.trim().split(/\s+/);
  const group = words.length > 1 && GROUP.test(words.at(-1)!) ? words.pop()! : null;
  const kinds = words.length > 1 ? kindsOf(words.at(-1)!) : null;
  if (kinds) words.pop();
  if (words.length === 0 || words[0] === "" || (kinds === null && words.length > 1)) return null;
  return { name: words.join(" "), kinds, group };
}

export function labelReadings(label: string): LabelParts[] {
  const readings: LabelParts[] = [];
  for (const parts of [labelParts(label), fromEnd(label)]) {
    if (parts && !readings.some((one) => sameParts(one, parts))) readings.push(parts);
  }
  return readings;
}

function sameParts(a: LabelParts, b: LabelParts): boolean {
  return a.name === b.name && a.group === b.group && String(a.kinds) === String(b.kinds);
}

// The interface offers only what the picker writes. Parts of a label, `+` and `-`
// after a date and any other order are typed by hand and mentioned nowhere in it,
// keep it so (user request, 2026-10-26).
export function mentionFields(content: string): MentionFields | null {
  const days: string[] = [];
  let from: string | null = null;
  let until: string | null = null;
  let time: string | null = null;
  const rest: string[] = [];
  for (const word of content.trim().split(/\s+/)) {
    const day = DATE.exec(word);
    const clock = TIME.exec(word);
    if (day && !isIsoDate(day[1])) return null;
    if (day && day[2] === "+") {
      if (from !== null) return null;
      from = day[1];
    } else if (day && day[2] === "-") {
      if (until !== null) return null;
      until = day[1];
    } else if (day) {
      if (!days.includes(day[1])) days.push(day[1]);
    } else if (clock) {
      if (time !== null) return null;
      time = `${clock[1].padStart(2, "0")}:${clock[2]}`;
    } else {
      rest.push(word);
    }
  }
  const label = rest.join(" ");
  if (labelReadings(label).length === 0) return null;
  if (time !== null && days.length === 0 && from === null && until === null) return null;
  return { label, days, from, until, time };
}

const LINK = /\b(?:https?:\/\/|www\.)[^\s<>"]+/gi;

// The address may hold one level of brackets, as Wikipedia's do.
const NAMED_LINK = /\[([^[\]\n]+)\]\(((?:https?:\/\/|www\.)(?:[^\s()]|\([^\s()]*\))+)\)/gi;

// Read on every start and keystroke: in linear time only.
export function notesLines(text: string): NotesLine[] {
  const lines: NotesLine[] = [];
  let start = 0;
  for (const line of text.split("\n")) {
    const task = TASK.exec(line);
    if (task) {
      const [prefix, indent, box] = task;
      lines.push({
        start,
        task: { done: box !== " ", at: start + prefix.length - 3 },
        heading: false,
        indent,
        pieces: inlinePieces(line.slice(prefix.length), start + prefix.length),
      });
    } else {
      const heading = HEADING.exec(line);
      const skip = heading ? heading[0].length : 0;
      lines.push({
        start,
        task: null,
        heading: heading !== null,
        indent: "",
        pieces: inlinePieces(line.slice(skip), start + skip),
      });
    }
    start += line.length + 1;
  }
  return lines;
}

export function toggleTask(text: string, at: number): string {
  const box = text[at];
  if (box !== " " && box !== "x" && box !== "X") return text;
  return text.slice(0, at) + (box === " " ? "x" : " ") + text.slice(at + 1);
}

function inlinePieces(text: string, start: number): NotesPiece[] {
  const pieces: NotesPiece[] = [];
  let last = 0;
  for (const match of text.matchAll(MENTION)) {
    const fields = mentionFields(match[1]);
    if (!fields) continue;
    const at = match.index;
    if (at > last) pieces.push(...namedLinkPieces(text.slice(last, at), start + last));
    pieces.push({ kind: "mention", start: start + at, text: match[0], ...fields });
    last = at + match[0].length;
  }
  if (last < text.length) pieces.push(...namedLinkPieces(text.slice(last), start + last));
  return pieces;
}

function namedLinkPieces(text: string, start: number): NotesPiece[] {
  const pieces: NotesPiece[] = [];
  let last = 0;
  for (const match of text.matchAll(NAMED_LINK)) {
    const href = hrefOf(match[2]);
    const label = match[1];
    if (!href || label.trim() === "") continue;
    const at = match.index;
    if (at > last) pieces.push(...linkPieces(text.slice(last, at), start + last));
    pieces.push({
      kind: "link",
      start: start + at + 1,
      end: start + at + match[0].length,
      text: label,
      href,
    });
    last = at + match[0].length;
  }
  if (last < text.length) pieces.push(...linkPieces(text.slice(last), start + last));
  return pieces;
}

function linkPieces(text: string, start: number): NotesPiece[] {
  const pieces: NotesPiece[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    const link = trimLink(match[0]);
    const href = hrefOf(link);
    if (!href) continue;
    const at = match.index;
    if (at > last) pieces.push({ kind: "text", start: start + last, text: text.slice(last, at) });
    pieces.push({
      kind: "link",
      start: start + at,
      end: start + at + link.length,
      text: link,
      href,
    });
    last = at + link.length;
  }
  if (last < text.length)
    pieces.push({ kind: "text", start: start + last, text: text.slice(last) });
  return pieces;
}

const MARKS = ".,;:!?'“”„‘’‚«»‹›…";

function trimLink(link: string): string {
  let round = count(link, ")") - count(link, "(");
  let square = count(link, "]") - count(link, "[");
  let end = link.length;
  for (; end > 0; end--) {
    const last = link[end - 1];
    if (last === ")" && round > 0) round--;
    else if (last === "]" && square > 0) square--;
    else if (!MARKS.includes(last)) break;
  }
  return link.slice(0, end);
}

function count(text: string, char: string): number {
  return text.split(char).length - 1;
}

function hrefOf(link: string): string | null {
  const absolute = /^www\./i.test(link) ? `https://${link}` : link;
  try {
    const url = new URL(absolute);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

export function insertLine(
  text: string,
  at: number,
  prefix: string,
): { text: string; caret: number } {
  const lineStart = at === 0 ? 0 : text.lastIndexOf("\n", at - 1) + 1;
  const found = text.indexOf("\n", at);
  const lineEnd = found === -1 ? text.length : found;
  if (text.slice(lineStart, lineEnd).trim() === "") {
    const next = text.slice(0, lineStart) + prefix + text.slice(lineEnd);
    return { text: next, caret: lineStart + prefix.length };
  }
  const next = text.slice(0, lineEnd) + "\n" + prefix + text.slice(lineEnd);
  return { text: next, caret: lineEnd + 1 + prefix.length };
}

export function insertInline(
  text: string,
  at: number,
  token: string,
  replace = 0,
): { text: string; caret: number } {
  const before = text.slice(0, at);
  const after = text.slice(at + replace);
  const inserted =
    (before === "" || /[\s(]$/.test(before) ? "" : " ") + token + (/^\s/.test(after) ? "" : " ");
  return { text: before + inserted + after, caret: before.length + inserted.length };
}

export function linkRange(text: string, from: number, to: number): { from: number; to: number } {
  from += Math.max(0, text.slice(from, to).search(/\S/));
  const start = from === 0 ? 0 : text.lastIndexOf("\n", from - 1) + 1;
  const line = text.slice(start).split("\n", 1)[0];
  const mark = TASK.exec(line) ?? HEADING.exec(line);
  const first = Math.max(from, start + (mark?.[0].length ?? 0));
  return { from: first, to: Math.max(first, to) };
}

export function insertLink(
  text: string,
  from: number,
  to: number,
  label: string,
  url: string,
): { text: string; caret: number } | null {
  const href = linkHref(url);
  if (!href) return null;
  const own = label.replace(/\s+/g, " ").trim() || href;
  const name = own.replace(/\[/g, "(").replace(/\]/g, ")");
  const address = href.replace(/\(/g, "%28").replace(/\)/g, "%29");
  const token = own === href && trimLink(address) === address ? address : `[${name}](${address})`;
  ({ from, to } = linkRange(text, from, to));
  while (to > from && /\s/.test(text[to - 1])) to--;
  while (from < to && /\s/.test(text[from])) from++;
  const before = text.slice(0, from);
  const after = text.slice(to);
  const inserted =
    (before === "" || /[\s(]$/.test(before) ? "" : " ") +
    token +
    (/^[\s.,;:!?)\]]/.test(after) ? "" : " ");
  return { text: before + inserted + after, caret: before.length + inserted.length };
}

export function changedRange(
  before: string,
  after: string,
): { from: number; to: number; inserted: string } {
  let from = 0;
  while (from < before.length && before[from] === after[from]) from++;
  let kept = 0;
  const most = Math.min(before.length, after.length) - from;
  while (kept < most && before.at(-1 - kept) === after.at(-1 - kept)) kept++;
  return { from, to: before.length - kept, inserted: after.slice(from, after.length - kept) };
}

function changedLines(before: string, after: string) {
  let { from, to, inserted } = changedRange(before, after);
  const lineStart = before.slice(0, from).lastIndexOf("\n") + 1;
  const lineHead = before.slice(lineStart, from);
  const onlyOne = from === to ? inserted : inserted === "" ? before.slice(from, to) : "";
  const wholeLines = onlyOne.endsWith(`\n${lineHead}`);
  if (wholeLines) {
    from -= lineHead.length;
    to -= lineHead.length;
  }
  return { from, to, wholeLines, linesGone: wholeLines && inserted === "" };
}

export function movedRange(
  before: string,
  after: string,
  range: { from: number; to: number },
): { from: number; to: number } | null {
  if (before === after) return range;
  const { from, to, wholeLines } = changedLines(before, after);
  if (range.to <= from && !(wholeLines && range.from === to)) return range;
  if (range.from < to) {
    const start = follow(before, after, range.from, "\n");
    const end = follow(before, after, range.to, "\n");
    const same = before.slice(range.from, range.to) === after.slice(start.at, end.at);
    return start.kept && end.kept && same ? { from: start.at, to: end.at } : null;
  }
  const by = after.length - before.length;
  return { from: range.from + by, to: range.to + by };
}

export function movedSelection(
  before: string,
  after: string,
  selected: { from: number; to: number },
): { from: number; to: number } {
  const moved = movedRange(before, after, selected);
  if (moved) return moved;
  const change = changedLines(before, after);
  if (change.linesGone) return { from: change.from, to: change.from };
  const from = follow(before, after, selected.from, /\s/).at;
  const to = follow(before, after, selected.to, /\s/).at;
  const same = before.slice(selected.from, selected.to) === after.slice(from, to);
  return { from, to: same ? to : from };
}

function follow(
  before: string,
  after: string,
  at: number,
  separator: string | RegExp,
): { at: number; kept: boolean } {
  const old = before.split(separator);
  const now = after.split(separator);
  let item = 0;
  let start = 0;
  while (start + old[item].length < at) start += old[item++].length + 1;
  const place = placeAfterEdits(old, now, item);
  if (place === null) return { at: changedRange(before, after).from, kept: false };
  let moved = 0;
  for (const { length } of now.slice(0, place)) moved += length + 1;
  moved = Math.min(moved, after.length);
  for (let i = start; i < at && before[i] === after[moved]; i++) moved++;
  return { at: moved, kept: old[item] === now[place] };
}

const MOST_EDITS = 2000;

// Myers' O(ND) diff, for one item only: its index in `after`, or the one it was taken out at.
function placeAfterEdits(
  before: readonly string[],
  after: readonly string[],
  item: number,
): number | null {
  const middle = MOST_EDITS + 1;
  const reached = new Int32Array(2 * middle + 1);
  const places = new Int32Array(reached.length);
  for (let edits = 0; edits <= MOST_EDITS; edits++) {
    for (let shift = -edits; shift <= edits; shift += 2) {
      const path = middle + shift;
      const adds = shift === -edits || (shift !== edits && reached[path - 1] < reached[path + 1]);
      const last = adds ? path + 1 : path - 1;
      let at = reached[last];
      let place = places[last];
      if (!adds) {
        if (at === item) place = at + 1 - shift;
        at++;
      }
      while (at < before.length && before[at] === after[at - shift]) {
        if (at === item) place = at - shift;
        at++;
      }
      reached[path] = at;
      places[path] = place;
      if (at >= before.length && at - shift >= after.length) return place;
    }
  }
  return null;
}

const EMAIL = /^[^/?#:]+@[^/?#:]+$/;

export function linkHref(url: string): string | null {
  const typed = url.trim();
  if (typed === "" || /\s/.test(typed) || EMAIL.test(typed)) return null;
  const absolute = /^[a-z][a-z\d+.-]*:(?!\d)/i.test(typed) ? typed : `https://${typed}`;
  try {
    const parsed = new URL(absolute);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.hostname.includes(".") || parsed.hostname === "localhost" ? parsed.href : null;
  } catch {
    return null;
  }
}

export function opensMention(text: string, at: number): boolean {
  return text[at] === "@" && (at === 0 || /[\s(]/.test(text[at - 1]));
}

export function typesMention(
  before: string,
  after: string,
  at: number,
  { inputType, data }: Pick<InputEvent, "inputType" | "data">,
): boolean {
  if (!opensMention(after, at)) return false;
  const overMarked = inputType === "insertText" && data === "@";
  const added = after.length === before.length + 1 && !inputType?.startsWith("history");
  return overMarked || added;
}

// Plain text has no schema, this is its check.
export function notesFromFile(
  bytes: BufferSource,
  max: number,
): { text: string } | { error: "encoding" | "length" } {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return { error: "encoding" };
  }
  if (text.includes("\0")) return { error: "encoding" };
  text = text.replace(/\r\n?/g, "\n");
  return text.length > max ? { error: "length" } : { text };
}
