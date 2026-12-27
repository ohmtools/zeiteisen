import { type ClassLink, readLink } from "./link";

// Places count UTF-16 units, as a caret does.

interface Part {
  /** In the line */
  from: number;
  to: number;
}

/** What the reading view shows as it is */
export interface PlainPiece extends Part {
  kind: "text";
  shows: string;
}

interface WebPiece extends Part {
  kind: "web";
  shows: string;
  /** Where in the line the words stand that are shown */
  showsFrom: number;
  address: string;
}

export interface ClassPiece extends Part {
  kind: "class";
  link: ClassLink;
}

export type Piece = PlainPiece | WebPiece | ClassPiece;

/** The marks of a task and of a heading are no pieces. */
export interface Line {
  text: string;
  /** `box`: the place of the character between the brackets */
  task?: { box: number; indent: string; isDone: boolean };
  isHeading: boolean;
  pieces: Piece[];
}

// [format] All of it. Long runs of brackets are easily pasted: every pattern has to take linear time.

const TASK = /^(\s*)[-*] \[([ xX])\] /;
const HEADING = /^#{1,3} /;
const CLASS = /@\[((?:[^\]@]|@(?!\[))*)\]/g;
const WEB =
  /\[(?!\s*\])([^[\]]+)\]\(((?:https?:\/\/|www\.)(?:[^\s()]|\([^\s()]*\))+)\)|\b(https?:\/\/|www\.)[^\s<>"]+/gi;

/** How long the mark of a task or heading is that a line begins with */
export const markOf = (line: string) =>
  (TASK.exec(line) ?? HEADING.exec(line))?.[0].length ?? 0;

function addressOf(text: string) {
  const address = /^www\./i.test(text) ? `https://${text}` : text;
  return URL.canParse(address) ? new URL(address).href : undefined;
}

const CLOSING: Record<string, string> = { ")": "(", "]": "[" };

const count = (text: string, sign: string) => text.split(sign).length - 1;

/** Without the marks of the sentence around it and brackets that it did not open */
function withoutEnd(address: string) {
  const open = new Map(
    Object.entries(CLOSING).map(([closing, opening]) => [
      closing,
      count(address, closing) - count(address, opening),
    ]),
  );
  let end = address.length;
  for (; end > 0; end--) {
    const last = address[end - 1];
    const tooMany = open.get(last) ?? 0;
    if (tooMany > 0) open.set(last, tooMany - 1);
    else if (!/[.,;:!?'"„“”‚‘’«»‹›…]/.test(last)) break;
  }
  return address.slice(0, end);
}

function webPieces(text: string, offset: number): WebPiece[] {
  return [...text.matchAll(WEB)].flatMap((match): WebPiece[] => {
    const [all, words, named, start] = match;
    const from = offset + match.index;
    const shows = words ?? withoutEnd(all);
    // "www..." has nothing behind its start.
    if (!named && shows.length <= start.length) return [];
    const address = addressOf(named ?? shows);
    if (!address) return [];
    const to = from + (named ? all : shows).length;
    const showsFrom = named ? from + 1 : from;
    return [{ kind: "web", from, to, shows, showsFrom, address }];
  });
}

/** The links, in their order. What looks like one to a class and is none stays text. */
function linksIn(text: string, start: number): Piece[] {
  const links: Piece[] = [];
  let from = start;
  for (const { 0: all, 1: content, index } of text
    .slice(start)
    .matchAll(CLASS)) {
    const at = start + index;
    const link = readLink(content);
    links.push(...webPieces(text.slice(from, at), from));
    from = at + all.length;
    if (link) links.push({ kind: "class", from: at, to: from, link });
  }
  return [...links, ...webPieces(text.slice(from), from)];
}

function readLine(text: string): Line {
  const task = TASK.exec(text);
  const start = markOf(text);
  const pieces: Piece[] = [];
  let read = start;
  const addText = (to: number) => {
    if (read < to)
      pieces.push({
        kind: "text",
        from: read,
        to,
        shows: text.slice(read, to),
      });
  };
  for (const link of linksIn(text, start)) {
    addText(link.from);
    pieces.push(link);
    read = link.to;
  }
  addText(text.length);
  return {
    text,
    task: task
      ? {
          box: task[1].length + 3,
          indent: task[1],
          isDone: task[2] !== " ",
        }
      : undefined,
    isHeading: !task && start > 0,
    pieces,
  };
}

/** Equal lines are the same object, also those of `before`: only what changed is read, and drawn. */
export function linesOf(text: string, before: Line[] = []): Line[] {
  const known = new Map(before.map((line) => [line.text, line]));
  return text.split("\n").map((one) => {
    const line = known.get(one) ?? readLine(one);
    known.set(one, line);
    return line;
  });
}

/** Of those that are equal to it, the nearest to a place */
export const placeOf = (lines: Line[], { text }: Line, place: number) =>
  lines
    .flatMap((line, i) => (line.text === text ? i : []))
    .sort((a, b) => Math.abs(a - place) - Math.abs(b - place))
    .at(0);

/** Where each line begins in the text */
export function startsOf(lines: Line[]): number[] {
  let next = 0;
  return lines.map(({ text }) => {
    const start = next;
    next += text.length + 1;
    return start;
  });
}

/** The text with the box at this place ticked or not */
export const ticked = (text: string, box: number) =>
  text.slice(0, box) + (text[box] === " " ? "x" : " ") + text.slice(box + 1);

export const classLinksIn = (lines: Line[]) =>
  lines.flatMap(({ pieces }) =>
    pieces.flatMap((piece) => (piece.kind === "class" ? piece.link : [])),
  );
