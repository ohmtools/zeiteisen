import type { TimetableName } from "@/lib/primitives/timetable";

export type Highlight = { timetableName: TimetableName; indexes: readonly number[] };

export type SubjectRef = { timetableName: TimetableName; index: number };

export function isHighlighted(entry: SubjectRef, highlight: Highlight): boolean {
  return entry.timetableName === highlight.timetableName && highlight.indexes.includes(entry.index);
}

export function sameHighlight(a: Highlight | null, b: Highlight | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.timetableName === b.timetableName &&
    a.indexes.length === b.indexes.length &&
    a.indexes.every((index, i) => b.indexes[i] === index)
  );
}
