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

/** Where the line of the caret lies in a text area of this width: another one is laid out up to there. */
function lineOfCaret(area: HTMLTextAreaElement, width: number) {
  const { selectionEnd, value } = area;
  // The word goes along: too long for a line, it stands in the next one as a whole.
  const [word] = /^\S*/.exec(value.slice(selectionEnd, selectionEnd + 200))!;
  const until = area.cloneNode() as HTMLTextAreaElement;
  until.value = value.slice(0, selectionEnd) + word;
  const { lineHeight, paddingLeft, paddingRight, paddingTop } =
    getComputedStyle(area);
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
  return { top, bottom };
}

/** Whether the line of the caret was to be seen */
export function isCaretIn(area: HTMLTextAreaElement, sight: Sight) {
  const { top, bottom } = lineOfCaret(area, sight.width);
  const middle = (top + bottom) / 2;
  return sight.top < middle && middle < sight.top + sight.height;
}

/** Scrolls no farther than it has to. */
export function showCaret(area: HTMLTextAreaElement) {
  const { top, bottom } = lineOfCaret(area, area.clientWidth);
  area.scrollTop = Math.min(
    top,
    Math.max(area.scrollTop, bottom - area.clientHeight),
  );
}
