import type { Group, GroupCategory } from "./group";
import { compareNames } from "./name";
import { getSubjectID, type SubjectID, type Subjects } from "./subject";
import type { Timetable, TimetableSubjectExtra } from "./timetable";

export type GroupNode = {
  group: Group | null;
  indexes: number[];
};

export type CategoryNode = {
  category: GroupCategory | null;
  groups: GroupNode[];
};

export type TimetableNode = {
  timetable: Timetable;
  categories: CategoryNode[];
};

export function buildTree(timetables: readonly Timetable[]): TimetableNode[] {
  return [...timetables]
    .sort((a, b) => compareNames(a.name, b.name))
    .map((timetable) => ({ timetable, categories: categoriesOf(timetable.subjects) }));
}

export function categoriesOf<T extends object>(subjects: Subjects<T>): CategoryNode[] {
  const ungrouped: number[] = [];
  const byCategory = new Map<GroupCategory, number[][]>();
  subjects.forEach((subject, _, i) => {
    if (!subject.group) {
      ungrouped.push(i);
      return;
    }
    const { category, index } = subject.group;
    let groups = byCategory.get(category);
    if (!groups) {
      groups = Array.from({ length: category }, () => []);
      byCategory.set(category, groups);
    }
    groups[index - 1]?.push(i);
  });

  const categories: CategoryNode[] = [];
  if (ungrouped.length > 0) {
    categories.push({ category: null, groups: [{ group: null, indexes: ungrouped }] });
  }
  for (const category of [...byCategory.keys()].sort((a, b) => a - b)) {
    categories.push({
      category,
      groups: byCategory.get(category)!.map((indexes, i) => ({
        group: { category, index: i + 1 },
        indexes,
      })),
    });
  }
  return categories;
}

export type SelectionState = "all" | "none" | "partial";

export function stateOf(
  subjects: Subjects<TimetableSubjectExtra>,
  indexes: readonly number[],
): SelectionState {
  const enabled = indexes.filter((i) => subjects.getExtra(i).enabled).length;
  if (enabled === 0) return "none";
  return enabled === indexes.length ? "all" : "partial";
}

export type ClassNode = {
  id: SubjectID;
  indexes: number[];
};

// Unused, stays (user decision), like the unused methods of Subjects.
export function classesOf<T extends object>(
  subjects: Subjects<T>,
  indexes: readonly number[],
): ClassNode[] {
  const classes = new Map<SubjectID, ClassNode>();
  for (const i of indexes) {
    const id = getSubjectID(subjects.getSubject(i));
    const node = classes.get(id);
    if (node) node.indexes.push(i);
    else classes.set(id, { id, indexes: [i] });
  }
  return [...classes.values()];
}
