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
  return part.toString();
}

function allOf(selection: Selection) {
  const marked = selection.getRangeAt(0).cloneRange();
  // Firefox marks the text between the buttons, each in a range of its own.
  const last = selection.getRangeAt(selection.rangeCount - 1);
  marked.setEnd(last.endContainer, last.endOffset);
  return marked;
}

/** What is marked in the reading view, as places in the text; a link that is touched counts whole. */
export function markedPlaces(
  view: Element,
  lines: Line[],
  selection: Selection | null,
): Places | null {
  if (!selection || selection.isCollapsed) return null;
  const marked = allOf(selection);
  // Else the whole page is marked, not words of the notes.
  if (!view.contains(marked.startContainer)) return null;
  const touched = lines.flatMap((line, i) =>
    marked.intersectsNode(view.children[i]) ? [{ line, i }] : [],
  );
  if (touched.length === 0) return null;
  const starts = startsOf(lines);
  const piecesIn = ({ line, i }: (typeof touched)[number]) => {
    const elements = view.children[i].querySelectorAll(PIECE);
    return line.pieces.flatMap((piece, j) =>
      marked.intersectsNode(elements[j])
        ? [{ piece, element: elements[j] }]
        : [],
    );
  };
  /** How much of a piece lies before one end of what is marked */
  const lengthTo = (element: Element, end: "start" | "end") => {
    const before = new Range();
    before.selectNodeContents(element);
    const container = marked[`${end}Container`];
    if (element.contains(container))
      before.setEnd(container, marked[`${end}Offset`]);
    else if (end === "start") return 0;
    return before.toString().length;
  };
  const [first, last] = [touched[0], touched.at(-1)!];
  const begin = piecesIn(first)[0];
  const end = piecesIn(last).at(-1);
  return {
    from:
      starts[first.i] +
      (begin
        ? begin.piece.from +
          (begin.piece.kind === "text" ? lengthTo(begin.element, "start") : 0)
        : first.line.text.length),
    to:
      starts[last.i] +
      (!end
        ? 0
        : end.piece.kind === "text"
          ? end.piece.from + lengthTo(end.element, "end")
          : end.piece.to),
  };
}

/**
 * The marked text of the reading view as it is shown, a class in words. The browsers leave out its button and,
 * some of them, empty lines.
 */
export function copiedText(view: Element, lines: Line[], selection: Selection) {
  if (selection.isCollapsed) return "";
  const marked = allOf(selection);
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
  return lines
    .slice(from, to + 1)
    .map(({ pieces }, i) => {
      const elements = view.children[from + i].querySelectorAll(PIECE);
      return pieces.map((piece, j) => said(piece, elements[j])).join("");
    })
    .join("\n");
}
