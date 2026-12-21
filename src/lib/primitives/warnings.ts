import { groupName, isOverlapping, type Group, type GroupCategory, type GroupName } from "./group";
import { getSubjectKey, type Subject, type SubjectKey } from "./subject";
import { enabledSubjects, type Timetable } from "./timetable";
import { categoriesOf } from "./tree";
import { isUnclearRepeat } from "./week";

export const Warn = {
  EmptyCategory: "empty-category",
  MultiGroupForSubject: "multi-group-for-subject",
  NonOverlap: "non-overlap",
  NoClassForSubject: "no-class-for-subject",
  ShRange: "sh-range",
} as const;

export type Warn = (typeof Warn)[keyof typeof Warn];

export type Warning =
  | { code: typeof Warn.EmptyCategory; category: GroupCategory | null }
  | {
      code: typeof Warn.MultiGroupForSubject;
      key: SubjectKey;
      subject: Subject;
      groups: GroupName[];
    }
  | { code: typeof Warn.NonOverlap; group: GroupName }
  | { code: typeof Warn.NoClassForSubject; key: SubjectKey; subject: Subject }
  | { code: typeof Warn.ShRange };

export function warningsFor(timetable: Timetable): Warning[] {
  const { subjects } = timetable;
  const enabled = (i: number) => subjects.getExtra(i).enabled;
  const warnings: Warning[] = [];

  const chosen: Group[] = [];
  for (const { category, groups } of categoriesOf(subjects)) {
    const active = groups.filter((g) => g.indexes.some(enabled));
    if (active.length === 0) {
      warnings.push({ code: Warn.EmptyCategory, category });
    } else if (active.length === 1 && active[0].group) {
      chosen.push(active[0].group);
    }
  }

  const [overlaps, blame] = isOverlapping(chosen);
  if (!overlaps) warnings.push({ code: Warn.NonOverlap, group: blame });

  const keys = new Map<SubjectKey, { subject: Subject; covered: boolean; groups: Group[] }>();
  subjects.forEach((subject, extra) => {
    const key = getSubjectKey(subject);
    const seen = keys.get(key) ?? { subject, covered: false, groups: [] };
    seen.covered ||= extra.enabled;
    const group = subject.group;
    if (
      extra.enabled &&
      group &&
      !seen.groups.some((g) => g.category === group.category && g.index === group.index)
    ) {
      seen.groups.push(group);
    }
    keys.set(key, seen);
  });
  for (const [key, { subject, covered, groups }] of keys) {
    if (!covered) warnings.push({ code: Warn.NoClassForSubject, key, subject });
    if (groups.length > 1) {
      warnings.push({
        code: Warn.MultiGroupForSubject,
        key,
        subject,
        groups: groups.sort((a, b) => a.category - b.category || a.index - b.index).map(groupName),
      });
    }
  }

  if (enabledSubjects(timetable).some(({ subject }) => isUnclearRepeat(subject.repeat))) {
    warnings.push({ code: Warn.ShRange });
  }

  return warnings;
}
