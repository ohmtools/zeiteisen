import type { Range } from "~/lib/notes/moves";

export const markedIn = ({
  selectionStart: from,
  selectionEnd: to,
}: HTMLTextAreaElement): Range => ({ from, to });

/** What can be seen of the text, in px */
export interface Sight {
  width: number;
  height: number;
  top: number;
}

export const sightOf = ({
  clientWidth: width,
  clientHeight: height,
  scrollTop: top,
}: HTMLTextAreaElement): Sight => ({ width, height, top });

/**
 * Where the line of a place lies in a text area of this width: the text is laid out up to there, in an element
 * for which browsers take a fraction of the time of another text area.
 */
function lineOf(area: HTMLTextAreaElement, place: number, width: number) {
  const { value } = area;
  const { lineHeight, paddingLeft, paddingRight, paddingTop } =
    getComputedStyle(area);
  // The word goes along: too long for a line, it stands in the next one as a whole.
  const [word] = /^\S*/.exec(value.slice(place, place + 200))!;
  const text = value.slice(0, place) + word;
  const until = document.createElement("div");
  until.className = area.className;
  // Else a last line that is empty would not count.
  until.textContent =
    text === "" || text.endsWith("\n") ? `${text}\u200b` : text;
  Object.assign(until.style, {
    position: "absolute",
    visibility: "hidden",
    boxSizing: "content-box",
    overflow: "hidden",
    height: "0",
    width: `${width - parseFloat(paddingLeft) - parseFloat(paddingRight)}px`,
  });
  area.after(until);
  const bottom = until.scrollHeight;
  until.remove();
  const top = bottom - parseFloat(lineHeight) - 2 * parseFloat(paddingTop);
  return { top, bottom, middle: (top + bottom) / 2 };
}

/** Whether the line of the caret was to be seen */
export function isCaretIn(area: HTMLTextAreaElement, sight: Sight) {
  const { middle } = lineOf(area, area.selectionEnd, sight.width);
  return sight.top < middle && middle < sight.top + sight.height;
}

const isAllSeen = (area: HTMLTextAreaElement) =>
  area.scrollHeight <= area.clientHeight;

/** Scrolls no farther than it has to. */
export function showCaret(area: HTMLTextAreaElement) {
  if (isAllSeen(area)) return;
  const { top, bottom } = lineOf(area, area.selectionEnd, area.clientWidth);
  area.scrollTop = Math.min(
    top,
    Math.max(area.scrollTop, bottom - area.clientHeight),
  );
}

/** Scrolls until the line of the caret lies at `y` of the window, if it does not. */
export function showCaretAt(area: HTMLTextAreaElement, y: number) {
  if (isAllSeen(area)) return;
  const { middle } = lineOf(area, area.selectionEnd, area.clientWidth);
  const below = y - area.getBoundingClientRect().top - area.clientTop;
  const away = middle - area.scrollTop - below;
  if (Math.abs(away) > parseFloat(getComputedStyle(area).lineHeight) / 2)
    area.scrollTop += away;
}

/** The line of the text with the caret, and how far below the upper edge its middle lies: unless all or none of it is seen */
export function writtenLine(area: HTMLTextAreaElement) {
  if (isAllSeen(area)) return;
  const { value, selectionEnd, clientWidth, clientHeight, scrollTop } = area;
  const before = value.slice(0, selectionEnd).split("\n");
  const from = selectionEnd - before.at(-1)!.length;
  const below = lineOf(area, from, clientWidth).middle - scrollTop;
  return below > 0 && below < clientHeight
    ? { line: before.length - 1, below }
    : undefined;
}
