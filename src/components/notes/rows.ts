import type { Line } from "~/lib/notes/read";
import { PIECE } from "./pressed";

// A row is told by its middle, in px from the upper edge of the whole text: as `scrollTop` counts, in both faces.

/** What can be seen of the text area, in px, and the letters that its rows depend on */
export interface Sight {
  width: number;
  height: number;
  top: number;
  fontSize: string;
  lineHeight: string;
}

/** A place in a line of the text, and how far its row lies below the upper edge of what is seen */
export interface Written {
  line: number;
  /** In the line */
  at: number;
  below: number;
}

export function sightOf(area: HTMLTextAreaElement): Sight {
  const { clientWidth: width, clientHeight: height, scrollTop: top } = area;
  const { fontSize, lineHeight } = getComputedStyle(area);
  return { width, height, top, fontSize, lineHeight };
}

const middleOf = ({ top, bottom }: DOMRect) => (top + bottom) / 2;

/** The upper edge of what is seen of a box, in the window */
const edgeOf = (box: HTMLElement) =>
  box.getBoundingClientRect().top + box.clientTop;

const halfRow = (box: Element) =>
  parseFloat(getComputedStyle(box).lineHeight) / 2;

function letterAt(text: Node, place: number) {
  const letter = new Range();
  letter.setStart(text, place);
  letter.setEnd(text, place + 1);
  return letter;
}

/**
 * The row of a place in a text area of this width and with these letters: the text is laid out up to there, in an
 * element for which browsers take a fraction of the time of another text area.
 */
function rowInArea(
  area: HTMLTextAreaElement,
  place: number,
  { width, fontSize, lineHeight } = sightOf(area),
) {
  const { value } = area;
  const { paddingLeft, paddingRight } = getComputedStyle(area);
  // The word goes along: too long for a row, it stands in the next one. Without one something has to be measured.
  const word = /^\S+/.exec(value.slice(place, place + 200))?.[0] ?? "\u200b";
  const until = document.createElement("div");
  until.className = area.className;
  const text = new Text(value.slice(0, place) + word);
  until.append(text);
  Object.assign(until.style, {
    position: "absolute",
    visibility: "hidden",
    boxSizing: "content-box",
    overflow: "hidden",
    height: "0",
    fontSize,
    lineHeight,
    width: `${width - parseFloat(paddingLeft) - parseFloat(paddingRight)}px`,
  });
  area.after(until);
  // The row of the caret itself: a word longer than that goes on below it.
  const box = letterAt(text, place).getBoundingClientRect();
  const row = middleOf(box) - edgeOf(until);
  until.remove();
  return row;
}

/** The row of a place in the reading view, `undefined` as long as its line is not made */
export function rowInView(
  view: HTMLElement,
  lines: Line[],
  { line, at }: Omit<Written, "below">,
) {
  const element = view.children[line];
  if (!element) return;
  const { pieces } = lines[line];
  // -1 behind them all: `at` takes the last one.
  const i = pieces.findIndex(({ to }) => at <= to);
  const piece = pieces.at(i);
  const shown = [...element.querySelectorAll(PIECE)].at(i) ?? element;
  const part =
    piece?.kind === "text"
      ? letterAt(
          shown.firstChild!,
          Math.min(Math.max(at - piece.from, 0), piece.shows.length - 1),
        )
      : shown;
  // A link may take several rows.
  const box = [...part.getClientRects()].at(piece && at >= piece.to ? -1 : 0)!;
  return middleOf(box) - edgeOf(view) + view.scrollTop;
}

const isSeen = (row: number, { top, height }: Sight) =>
  top < row && row < top + height;

/** Whether the row of the caret was to be seen */
export const isCaretIn = (area: HTMLTextAreaElement, sight: Sight) =>
  isSeen(rowInArea(area, area.selectionEnd, sight), sight);

const isAllSeen = (area: HTMLTextAreaElement) =>
  area.scrollHeight <= area.clientHeight;

/** The caret, or else the start of its line, if one of them is seen and not all */
export function writtenPlace(area: HTMLTextAreaElement): Written | undefined {
  if (isAllSeen(area)) return;
  const sight = sightOf(area);
  const { value, selectionEnd } = area;
  const before = value.slice(0, selectionEnd).split("\n");
  const caret = before.at(-1)!.length;
  for (const at of [caret, 0]) {
    const row = rowInArea(area, selectionEnd - caret + at, sight);
    if (isSeen(row, sight))
      return { line: before.length - 1, at, below: row - sight.top };
  }
}

/** Scrolls until a row lies so far `below` the upper edge of what is seen, if another one does. */
export function putRow(face: HTMLElement, row: number, below: number) {
  const away = row - face.scrollTop - below;
  if (Math.abs(away) > halfRow(face)) face.scrollTop += away;
}

/** The same for the row of the caret and a `y` of the window */
export function showCaretAt(area: HTMLTextAreaElement, y: number) {
  if (isAllSeen(area)) return;
  putRow(area, rowInArea(area, area.selectionEnd), y - edgeOf(area));
}

/** Scrolls no farther than it has to. */
export function showCaret(area: HTMLTextAreaElement) {
  if (isAllSeen(area)) return;
  const row = rowInArea(area, area.selectionEnd);
  const half = halfRow(area) + parseFloat(getComputedStyle(area).paddingTop);
  area.scrollTop = Math.min(
    row - half,
    Math.max(area.scrollTop, row + half - area.clientHeight),
  );
}
