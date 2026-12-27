import type { Range as Places } from "~/lib/notes/moves";
import { type Line, type Piece, startsOf } from "~/lib/notes/read";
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
  return part;
}

function allOf(selection: Selection) {
  const marked = selection.getRangeAt(0).cloneRange();
  // Firefox marks the text between the buttons, each in a range of its own.
  const last = selection.getRangeAt(selection.rangeCount - 1);
  marked.setEnd(last.endContainer, last.endOffset);
  return marked;
}

/** What is marked in the reading view, as places in the text; a link of which something is marked counts whole. */
export function markedPlaces(
  view: Element,
  lines: Line[],
  selection: Selection | null,
): Places | null {
  if (!selection || selection.isCollapsed) return null;
  const marked = allOf(selection);
  // Else the whole page is marked, not words of the notes.
  if (
    !view.contains(marked.startContainer) &&
    !view.contains(marked.endContainer)
  )
    return null;
  const starts = startsOf(lines);
  const places = lines.flatMap(({ pieces }, i) => {
    const line = view.children[i];
    if (!marked.intersectsNode(line)) return [];
    const elements = line.querySelectorAll(PIECE);
    return pieces.flatMap((piece, j) => {
      const part = partIn(marked, elements[j]);
      const { length } = part.toString();
      if (!length) return [];
      const from = starts[i] + piece.from;
      if (piece.kind !== "text") return { from, to: starts[i] + piece.to };
      const before = new Range();
      before.selectNodeContents(elements[j]);
      before.setEnd(part.startContainer, part.startOffset);
      const begin = from + before.toString().length;
      return { from: begin, to: begin + length };
    });
  });
  const [first, last] = [places[0], places.at(-1)];
  return last ? { from: first.from, to: last.to } : null;
}

/**
 * The marked text of the reading view as it is shown, a class in words. The browsers leave out its button and,
 * some of them, empty lines.
 */
export function copiedText(view: Element, lines: Line[], selection: Selection) {
  if (selection.isCollapsed) return "";
  const marked = allOf(selection);
  const said = (piece: Piece, element: Element) => {
    const shown = partIn(marked, element).toString();
    return shown && piece.kind === "class"
      ? textInstead(piece.link, sayNotes)
      : shown;
  };
  const isMarked = (_: Line, i: number) =>
    marked.intersectsNode(view.children[i]);
  const from = lines.findIndex(isMarked);
  const to = lines.findLastIndex(isMarked);
  return lines
    .slice(from, to + 1)
    .map(({ pieces }, i) => {
      const elements = view.children[from + i].querySelectorAll(PIECE);
      return pieces.map((piece, j) => said(piece, elements[j])).join("");
    })
    .join("\n");
}
