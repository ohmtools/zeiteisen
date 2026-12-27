import { isUnclear } from "~/lib/grid/texts";
import type { Language } from "~/lib/ohmtools/language";
import { type Group, writtenGroup } from "~/lib/model/groups";
import type { Entry } from "~/lib/model/profile";
import { misfitting } from "./fit";
import type { SayGroups } from "./say";
import { groupsOn, isUsed, type Subject, subjectsOf } from "./subjects";
import { treeOf } from "./tree";

const byNumber = (a: Group, b: Group) =>
  a.category - b.category || a.index - b.index;

/** "2.1, 2.2; 3.1, 3.3": subjects that begin with the same category share a list, and each group is named once. */
function written(groups: Group[][]) {
  const lists = new Map<number, Map<string, Group>>();
  for (const ofSubject of groups) {
    const { category } = ofSubject[0];
    const list = lists.get(category) ?? new Map<string, Group>();
    for (const group of ofSubject) list.set(writtenGroup(group), group);
    lists.set(category, list);
  }
  const named = new Set<string>();
  return [...lists.values()]
    .map((list) =>
      [...list.values()]
        .sort(byNumber)
        .map(writtenGroup)
        .filter((group) => named.size < named.add(group).size)
        .join(", "),
    )
    .filter(Boolean)
    .join("; ");
}

/** What does not go well together in a timetable, one line for each kind however many subjects it is about */
export function warningsOf(
  { entries }: { entries: Entry[] },
  say: SayGroups,
  language: Language,
): string[] {
  const tree = treeOf(entries);
  const cells = tree.flatMap((category) => category.cells);
  const subjects = subjectsOf(cells, entries);
  const list = new Intl.ListFormat(language);
  const named = (subjects: Subject[]) =>
    list.format(
      subjects.map(({ name, kinds }) =>
        say("quoted", { text: `${name} (${kinds.join()})` }),
      ),
    );

  const single = tree.map(groupsOn).filter((groups) => groups.length === 1);
  const alone = misfitting(single.flat());
  const several = subjects.filter((subject) => groupsOn(subject).length > 1);
  const off = subjects.filter(({ cells }) => !cells.some(isUsed));
  const isHalf = entries.some(({ isOn, lesson }) => isOn && isUnclear(lesson));
  return [
    alone && say("warnNoOverlap", { group: writtenGroup(alone) }),
    several.length > 0 &&
      say("warnSeveralGroups", {
        subjects: named(several),
        groups: written(several.map(groupsOn)),
      }),
    off.length > 0 && say("warnEveryClassOff", { subjects: named(off) }),
    isHalf && say("warnHalfUnknown"),
  ].filter((line) => typeof line === "string");
}
