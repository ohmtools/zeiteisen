import type { GroupCategory } from "@/lib/primitives/group";
import type { Timetable, TimetableName } from "@/lib/primitives/timetable";
import { categoriesOf, type CategoryNode } from "@/lib/primitives/tree";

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

// `category` null: the subjects without a group.
export type CategoryRef = { timetableName: TimetableName; category: GroupCategory | null };

function categoryNode(
  { timetableName, category }: CategoryRef,
  timetables: readonly Timetable[],
): CategoryNode | undefined {
  const timetable = timetables.find((one) => one.name === timetableName);
  return timetable && categoriesOf(timetable.subjects).find((one) => one.category === category);
}

export function categoryStillThere(
  ref: CategoryRef | null,
  timetables: readonly Timetable[],
): CategoryRef | null {
  return ref && categoryNode(ref, timetables) ? ref : null;
}

export function categoryHighlight(
  ref: CategoryRef | null,
  timetables: readonly Timetable[],
): Highlight | null {
  const node = ref && categoryNode(ref, timetables);
  if (!node) return null;
  return {
    timetableName: ref.timetableName,
    indexes: node.groups.flatMap((group) => group.indexes),
  };
}
