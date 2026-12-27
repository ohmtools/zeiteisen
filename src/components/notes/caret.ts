import type { Range } from "~/lib/notes/moves";

export const markedIn = ({
  selectionStart: from,
  selectionEnd: to,
}: HTMLTextAreaElement): Range => ({ from, to });

/** What the rows of the text depend on */
interface Layout {
  width: number;
  fontSize: string;
  lineHeight: string;
}

/** What can be seen of the text, in px */
export interface Sight extends Layout {
  height: number;
  top: number;
}

export function sightOf(area: HTMLTextAreaElement): Sight {
  const { clientWidth: width, clientHeight: height, scrollTop: top } = area;
  const { fontSize, lineHeight } = getComputedStyle(area);
  return { width, height, top, fontSize, lineHeight };
}

/**
 * Where the line of a place lies in a text area with this layout: the text is laid out up to there, in an element
 * for which browsers take a fraction of the time of another text area.
 */
function lineOf(
  area: HTMLTextAreaElement,
  place: number,
  { width, fontSize, lineHeight }: Layout = sightOf(area),
) {
  const { value } = area;
  const { paddingLeft, paddingRight, paddingTop } = getComputedStyle(area);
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
  const letter = new Range();
  letter.setStart(text, place);
  letter.setEnd(text, place + 1);
  const box = letter.getBoundingClientRect();
  const middle =
    (box.top + box.bottom) / 2 -
    until.getBoundingClientRect().top -
    until.clientTop;
  until.remove();
  const half = parseFloat(lineHeight) / 2 + parseFloat(paddingTop);
  return { top: middle - half, bottom: middle + half, middle };
}

/** Whether the line of the caret was to be seen */
export function isCaretIn(area: HTMLTextAreaElement, sight: Sight) {
  const { middle } = lineOf(area, area.selectionEnd, sight);
  return sight.top < middle && middle < sight.top + sight.height;
}

const isAllSeen = (area: HTMLTextAreaElement) =>
  area.scrollHeight <= area.clientHeight;

/** Scrolls no farther than it has to. */
export function showCaret(area: HTMLTextAreaElement) {
  if (isAllSeen(area)) return;
  const { top, bottom } = lineOf(area, area.selectionEnd);
  area.scrollTop = Math.min(
    top,
    Math.max(area.scrollTop, bottom - area.clientHeight),
  );
}

/** Scrolls until the line of the caret lies at `y` of the window, if it does not. */
export function showCaretAt(area: HTMLTextAreaElement, y: number) {
  if (isAllSeen(area)) return;
  const { middle } = lineOf(area, area.selectionEnd);
  const below = y - area.getBoundingClientRect().top - area.clientTop;
  const away = middle - area.scrollTop - below;
  if (Math.abs(away) > parseFloat(getComputedStyle(area).lineHeight) / 2)
    area.scrollTop += away;
}

/** The line of the text with the caret, and how far below the upper edge of the sight the middle of its first row lies */
export interface Written {
  line: number;
  below: number;
}

/** Unless all or none of it is seen */
export function writtenLine(area: HTMLTextAreaElement): Written | undefined {
  if (isAllSeen(area)) return;
  const { value, selectionEnd, clientHeight, scrollTop } = area;
  const before = value.slice(0, selectionEnd).split("\n");
  const from = selectionEnd - before.at(-1)!.length;
  const belowEdge = (place: number) => lineOf(area, place).middle - scrollTop;
  const isSeen = (below: number) => below > 0 && below < clientHeight;
  const below = belowEdge(from);
  return isSeen(below) || isSeen(belowEdge(selectionEnd))
    ? { line: before.length - 1, below }
    : undefined;
}
