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

const isSeen = (row: number, { top, height }: Sight) =>
  top < row && row < top + height;

/** Whether the row of the caret was to be seen */
export const isCaretIn = (area: HTMLTextAreaElement, sight: Sight) =>
  isSeen(rowInArea(area, area.selectionEnd, sight), sight);

const isAllSeen = (area: HTMLTextAreaElement) =>
  area.scrollHeight <= area.clientHeight;

/** The line of the caret, if that is seen and not all; `below`: how far its first row lies below the upper edge */
export function writtenLine(area: HTMLTextAreaElement) {
  const sight = sightOf(area);
  if (isAllSeen(area) || !isCaretIn(area, sight)) return;
  const { value, selectionEnd } = area;
  const before = value.slice(0, selectionEnd).split("\n");
  const start = selectionEnd - before.at(-1)!.length;
  return {
    line: before.length - 1,
    below: rowInArea(area, start, sight) - sight.top,
  };
}

/** Scrolls the reading view until this line lies as far below its upper edge. */
export function putLine(
  view: HTMLElement,
  { line, below }: { line: number; below: number },
) {
  const element = view.children[line];
  const [row] = (element.querySelector(PIECE) ?? element).getClientRects();
  view.scrollTop += middleOf(row) - edgeOf(view) - below;
}

/** Scrolls until the row of the caret lies at a `y` of the window, if another one does. */
export function showCaretAt(area: HTMLTextAreaElement, y: number) {
  if (isAllSeen(area)) return;
  const row = rowInArea(area, area.selectionEnd);
  const away = row - area.scrollTop - (y - edgeOf(area));
  if (Math.abs(away) > halfRow(area)) area.scrollTop += away;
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
