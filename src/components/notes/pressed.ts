import { type Line, startsOf } from "~/lib/notes/read";

/** On each piece of a line in the reading view; the lines are its children. */
export const PIECE = "[data-piece]";

/** Of a piece: its line and its place in there */
export interface Spot {
  line: number;
  piece: number;
}

export const pieceAt = (view: Element, { line, piece }: Spot) =>
  view.children[line]?.querySelectorAll<HTMLElement>(PIECE)[piece];

interface Point {
  x: number;
  y: number;
}

/** The nearest box to a point: the row counts before the distance in it. */
function nearestTo({ x, y }: Point, pieces: Element[]) {
  const away = (at: number, from: number, to: number) =>
    Math.max(from - at, 0, at - to);
  return pieces
    .flatMap((element, i) =>
      [...element.getClientRects()].map((box) => ({ element, i, box })),
    )
    .map((one) => ({
      ...one,
      row: away(y, one.box.top, one.box.bottom),
      inRow: away(x, one.box.left, one.box.right),
    }))
    .sort((a, b) => a.row - b.row || a.inRow - b.inRow)[0];
}

/** The place in the document's text that lies under a point */
function caretAt({ x, y }: Point) {
  // Safari before 26.2 has only the other one.
  if (document.caretPositionFromPoint) {
    const caret = document.caretPositionFromPoint(x, y);
    return caret && { node: caret.offsetNode, offset: caret.offset };
  }
  const range = document.caretRangeFromPoint(x, y);
  return range && { node: range.startContainer, offset: range.startOffset };
}

const within = (at: number, from: number, to: number) =>
  Math.min(Math.max(at, from), to);

/** Before or behind a link by the half that is nearer, in a text at the letter */
function placeInLine(line: Line, element: Element, point: Point) {
  const nearest = nearestTo(point, [...element.querySelectorAll(PIECE)]);
  if (!nearest) return line.text.length;
  const { box, i } = nearest;
  const piece = line.pieces[i];
  if (piece.kind !== "text")
    return point.x < box.left + box.width / 2 ? piece.from : piece.to;
  const caret = caretAt({
    x: within(point.x, box.left + 0.5, box.right - 0.5),
    y: (box.top + box.bottom) / 2,
  });
  return caret && nearest.element.contains(caret.node)
    ? Math.min(piece.from + caret.offset, piece.to)
    : piece.to;
}

/** The middle of the row in which a place of a line stands, in the window */
export function rowOf(element: Element, line: Line, at: number) {
  const last = line.pieces.length - 1;
  const i = line.pieces.findIndex(({ to }) => at <= to);
  const piece = line.pieces[i < 0 ? last : i];
  const shown = element.querySelectorAll(PIECE)[i < 0 ? last : i];
  let boxes = shown?.getClientRects();
  if (piece?.kind === "text") {
    const letter = new Range();
    const from = within(at - piece.from, 0, piece.shows.length - 1);
    letter.setStart(shown.firstChild!, from);
    letter.setEnd(shown.firstChild!, from + 1);
    boxes = letter.getClientRects();
  }
  const box = boxes?.[piece && at >= piece.to ? boxes.length - 1 : 0];
  if (box) return (box.top + box.bottom) / 2;
  const { lineHeight } = getComputedStyle(element);
  return element.getBoundingClientRect().top + parseFloat(lineHeight) / 2;
}

/** Where the caret goes in the notes for a press in the reading view; below them to their end */
export function placeOfPress(view: Element, lines: Line[], point: Point) {
  const elements = [...view.children];
  const pressed = elements.findIndex(
    (line) => point.y < line.getBoundingClientRect().bottom,
  );
  const i = pressed < 0 ? lines.length - 1 : pressed;
  return (
    startsOf(lines)[i] +
    (pressed < 0
      ? lines[i].text.length
      : placeInLine(lines[i], elements[i], point))
  );
}
