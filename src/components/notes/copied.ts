import type { Line, Piece } from "~/lib/notes/read";
import { textInstead } from "~/lib/notes/say";
import { sayNotes } from "~/state/notes";
import { PIECE } from "./pressed";

/** What is marked of an element's text */
function partIn(marked: Range, element: Element) {
  const part = new Range();
  part.selectNodeContents(element);
  if (marked.compareBoundaryPoints(Range.START_TO_START, part) > 0)
    part.setStart(marked.startContainer, marked.startOffset);
  if (marked.compareBoundaryPoints(Range.END_TO_END, part) < 0)
    part.setEnd(marked.endContainer, marked.endOffset);
  return part.toString();
}

/**
 * The marked text of the reading view as it is shown, a class in words. The browsers leave out its button and,
 * some of them, empty lines.
 */
export function copiedText(view: Element, lines: Line[], selection: Selection) {
  const marked = selection.getRangeAt(0).cloneRange();
  // Firefox marks the text between the buttons, each in a range of its own.
  const last = selection.getRangeAt(selection.rangeCount - 1);
  marked.setEnd(last.endContainer, last.endOffset);
  const said = (piece: Piece, element: Element) => {
    if (!marked.intersectsNode(element)) return "";
    return piece.kind === "class"
      ? textInstead(piece.link, sayNotes)
      : partIn(marked, element);
  };
  const isMarked = (_: Line, i: number) =>
    marked.intersectsNode(view.children[i]);
  const from = lines.findIndex(isMarked);
  const to = lines.findLastIndex(isMarked);
  const texts = lines.slice(from, to + 1).map(({ pieces }, i) => {
    const elements = view.children[from + i].querySelectorAll(PIECE);
    return pieces.map((piece, j) => said(piece, elements[j])).join("");
  });
  // Three clicks mark a line up to the start of the next one.
  if (from < to && !texts.at(-1) && lines[to].text) texts.pop();
  return texts.join("\n");
}
