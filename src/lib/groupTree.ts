import { getLocale, m } from "@/i18n";
import type { Toggle } from "@/lib/groupToggle";
import { keptPrefix, type Kept } from "@/lib/kept";
import { groupName, type GroupCategory } from "@/lib/primitives/group";
import type { ProfileName } from "@/lib/primitives/profile";
import type { Subject, Subjects } from "@/lib/primitives/subject";
import type { Timetable, TimetableName, TimetableSubjectExtra } from "@/lib/primitives/timetable";
import { stateOf, type CategoryNode, type GroupNode } from "@/lib/primitives/tree";
import { datesByClock, datesLabel, dayName, rhythmShort, slotShort } from "@/lib/subjects";

type Items = Subjects<TimetableSubjectExtra>;

type AllKept = ReadonlyMap<string, Kept>;

export function keptOfTimetable(
  kept: AllKept,
  profile: ProfileName,
  timetable: TimetableName,
): AllKept {
  const prefix = keptPrefix(profile, timetable);
  return new Map(
    [...kept]
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, value]) => [key.slice(prefix.length), value]),
  );
}

export function withToggled(
  kept: AllKept,
  profile: ProfileName,
  timetable: TimetableName,
  toggle: Toggle,
): AllKept {
  const prefix = keptPrefix(profile, timetable);
  const next = new Map(kept);
  for (const [key, value] of toggle.kept) {
    if (value) next.set(prefix + key, value);
    else next.delete(prefix + key);
  }
  return next;
}

export function partialText(category: CategoryNode, subjects: Items): string | null {
  const partial = category.groups.flatMap(({ group, indexes }) =>
    group && stateOf(subjects, indexes) === "partial" ? [groupName(group)] : [],
  );
  if (partial.length === 0) return null;
  const list = new Intl.ListFormat(getLocale(), { type: "conjunction" });
  return m.tree_partial({ groups: list.format(partial) });
}

type RowGroup = { group: GroupNode; indexes: number[] };

export type SubjectRow = { key: string; name: string; kinds: string; groups: RowGroup[] };

// What a button is found by once its section or view was built anew.
export const focusKey = {
  category: (name: TimetableName, category: GroupCategory | null) => `${name}\n${category}`,
  timetable: (name: TimetableName) => name,
  update: (name: TimetableName) => `${name}\nupdate`,
  add: "\nadd",
  edit: (index: number) => `edit\n${index}`,
  subject: (subject: Subject) => `${subject.name}\n${subject.kind.join(", ")}`,
};

// The buttons that take the focus once the editor closes, the first one there does.
export function focusKeysAfterEdit(
  { name, subjects }: Timetable,
  index: number,
  now: readonly Timetable[],
): string[] {
  const before = focusKey.subject(subjects.getSubject(index));
  const left = now.find((one) => one.name === name)?.subjects;
  if (!left || left.length < subjects.length) return [before];
  return [focusKey.edit(index), focusKey.subject(left.getSubject(index)), before];
}

export function subjectRows(category: CategoryNode, subjects: Items): SubjectRow[] {
  const rows = new Map<string, SubjectRow>();
  for (const group of category.groups) {
    for (const index of group.indexes) {
      const subject = subjects.getSubject(index);
      const kinds = subject.kind.join(", ");
      const key = focusKey.subject(subject);
      const row = rows.get(key) ?? { key, name: subject.name, kinds, groups: [] };
      const at = row.groups.find((one) => one.group === group);
      if (at) at.indexes.push(index);
      else row.groups.push({ group, indexes: [index] });
      rows.set(key, row);
    }
  }
  return [...rows.values()].sort(
    (a, b) => a.name.localeCompare(b.name, getLocale()) || a.kinds.localeCompare(b.kinds),
  );
}

export function rowsFound(rows: readonly SubjectRow[], query: string): SubjectRow[] {
  const lower = (text: string) => text.toLocaleLowerCase(getLocale());
  const wanted = lower(query.trim());
  return rows.filter((row) => lower(`${row.name} ${row.kinds}`).includes(wanted));
}

export function usedAndRest(
  row: SubjectRow,
  subjects: Items,
): { used: RowGroup[]; rest: RowGroup[] } {
  const isUsed = (one: RowGroup) => stateOf(subjects, one.indexes) !== "none";
  return {
    used: row.groups.filter(isUsed),
    rest: row.groups.filter((one) => !isUsed(one)),
  };
}

export function rowProblem(used: readonly RowGroup[]): string | null {
  if (used.length === 1) return null;
  return used.length === 0 ? m.tree_subject_none() : m.tree_subject_multi();
}

// A partly picked group keeps its pick.
export function onlyGroup(
  row: SubjectRow,
  only: RowGroup,
  subjects: Items,
): { off: number[]; on: number[] } {
  return {
    off: row.groups.filter((one) => one !== only).flatMap((one) => one.indexes),
    on: stateOf(subjects, only.indexes) === "none" ? only.indexes : [],
  };
}

export function classLine({ repeat }: Subject): string {
  const parts =
    repeat.type === "I"
      ? [datesLabel(repeat.dates, slotShort), datesByClock(repeat.dates)[0].location]
      : [`${dayName(repeat.day)} ${slotShort(repeat)}`, rhythmShort(repeat), repeat.location];
  return parts.filter(Boolean).join(" · ");
}
