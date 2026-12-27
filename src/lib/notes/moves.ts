/** A caret (`from` and `to` equal) or what is marked in the notes */
export interface Range {
  from: number;
  to: number;
}

export interface Moved {
  /** Where an open popup writes to: `null` if the text there is another one now */
  popup: Range | null;
  /** What is marked in the text afterwards */
  selection: Range;
}

/** A piece of the text before and what stands there now */
interface Changed {
  before: Range;
  after: Range;
}

function commonStart(a: string[] | string, b: string[] | string, most: number) {
  let count = 0;
  while (count < most && a[count] === b[count]) count++;
  return count;
}

function commonEnd(a: string[] | string, b: string[] | string, most: number) {
  let count = 0;
  while (count < most && a[a.length - 1 - count] === b[b.length - 1 - count])
    count++;
  return count;
}

/** The one range that differs: `text` stands there afterwards. */
export function changeBetween(before: string, after: string) {
  const most = Math.min(before.length, after.length);
  const from = commonStart(before, after, most);
  const end = commonEnd(before, after, most - from);
  return {
    from,
    to: before.length - end,
    text: after.slice(from, after.length - end),
  };
}

const linesIn = (text: string) => text.split("\n").length;

/** Whether a browser puts it in like typing in no time: for each new line it lays out the whole text again. */
export const isQuick = (put: string, whole: string) =>
  (linesIn(put) - 1) * linesIn(whole) <= 50_000;

const lengthOf = (lines: string[]) =>
  lines.reduce((sum, line) => sum + line.length + 1, 0);

/** Where the lines differ: line by line if they are as many, else as one block */
function changesBetween(before: string, after: string): Changed[] {
  const old = before.split("\n");
  const now = after.split("\n");
  const most = Math.min(old.length, now.length);
  const start = commonStart(old, now, most);
  const end = commonEnd(old, now, most - start);
  const [oldLines, nowLines] = [old, now].map((lines) =>
    lines.slice(start, lines.length - end),
  );
  let from = lengthOf(old.slice(0, start));
  if (oldLines.length !== nowLines.length) {
    const range = (text: string, lines: string[]): Range => {
      const to = from + lengthOf(lines);
      // The last line has no break behind it: the one before it goes along.
      return to > text.length
        ? { from: Math.max(0, from - 1), to: text.length }
        : { from, to };
    };
    return [{ before: range(before, oldLines), after: range(after, nowLines) }];
  }
  let shift = 0;
  return oldLines.map((line, i) => {
    const next = nowLines[i];
    const changed = {
      before: { from, to: from + line.length },
      after: { from: from + shift, to: from + shift + next.length },
    };
    from += line.length + 1;
    shift += next.length - line.length;
    return changed;
  });
}

/**
 * Another tab has changed the notes: caret and marks stay with their own words. A line that is new above, or
 * several that change at once, move nothing else.
 */
export function moved(before: string, after: string, marked: Range): Moved {
  const changes = changesBetween(before, after);
  const changeAt = (place: number) =>
    changes.find(
      (change) =>
        change.before.from <= place &&
        (place < change.before.to ||
          // The end of a line belongs to it, the end of a block to what follows.
          (place === change.before.to &&
            (before[place] === "\n" || place === before.length))),
    );

  function placeOf(place: number) {
    const change = changeAt(place);
    if (!change) {
      const last = changes.findLast(({ before }) => before.to <= place);
      return {
        place: place + (last ? last.after.to - last.before.to : 0),
        isKept: true,
      };
    }
    const [old, now] = [
      before.slice(change.before.from, change.before.to),
      after.slice(change.after.from, change.after.to),
    ];
    const at = place - change.before.from;
    const most = Math.min(old.length, now.length);
    const start = commonStart(old, now, most);
    const end = commonEnd(old, now, most - start);
    if (at <= start) return { place: change.after.from + at, isKept: true };
    return at >= old.length - end
      ? { place: change.after.to - (old.length - at), isKept: true }
      : { place: change.after.from + start, isKept: false };
  }

  const from = placeOf(marked.from);
  const to = placeOf(marked.to);
  const text = before.slice(marked.from, marked.to);
  if (from.isKept && after.slice(from.place, to.place) === text) {
    const range = { from: from.place, to: to.place };
    return { popup: range, selection: range };
  }
  const change = changeAt(marked.from);
  const again =
    text && change
      ? after.slice(change.after.from, change.after.to).indexOf(text)
      : -1;
  const start = again < 0 ? from.place : change!.after.from + again;
  return {
    popup: null,
    selection: { from: start, to: again < 0 ? start : start + text.length },
  };
}

/** Which line of `after` a line of `before` is, by their numbers; `undefined` if it is another one or not to be told */
export function movedLine(before: string, after: string, line: number) {
  const [old, now] = [before.split("\n"), after.split("\n")];
  const from = lengthOf(old.slice(0, line));
  const { popup } = moved(before, after, { from, to: from + old[line].length });
  const place = popup && linesIn(after.slice(0, popup.from)) - 1;
  if (place !== null && now[place] === old[line]) return place;
  const isAlone = (lines: string[]) =>
    lines.filter((one) => one === old[line]).length === 1;
  return isAlone(old) && isAlone(now) ? now.indexOf(old[line]) : undefined;
}

/** What was typed into `before`, in the text that another tab has made of it meanwhile */
export function joined(before: string, typed: string, now: string) {
  const { from, to, text } = changeBetween(before, typed);
  const { popup, selection } = moved(before, now, { from, to });
  const at = popup ?? { from: selection.from, to: selection.from };
  return now.slice(0, at.from) + text + now.slice(at.to);
}
