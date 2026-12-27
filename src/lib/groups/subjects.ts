import { rhythmInBlock } from "~/lib/grid/texts";
import type { Group } from "~/lib/model/groups";
import type { Kind, Lesson, Slot } from "~/lib/model/lesson";
import type { Entry } from "~/lib/model/profile";
import { searched } from "~/lib/search";
import {
  clockText,
  columnText,
  dateText,
  dateWithWeekday,
  timesText,
} from "~/lib/time/labels";
import type { SayLate } from "~/lib/time/say";
import { byTime } from "~/lib/time/when";
import { subjectKey } from "./keys";
import { type Category, type Cell, cellOf, treeOf } from "./tree";

/** All classes with the same name and the same kinds */
export interface Subject {
  key: string;
  name: string;
  kinds: Kind[];
  /** Those of its groups that have classes, by number */
  cells: Cell[];
}

/** What these groups hold, in the order of the file */
export function subjectsOf(cells: Cell[], entries: Entry[]): Subject[] {
  const keys = entries.map(({ lesson }) => subjectKey(lesson));
  const places = cells.flatMap((cell) => cell.places).toSorted((a, b) => a - b);
  const inOrder = new Set(places.map((place) => keys[place]));
  return [...inOrder].map((key) => {
    const { name, kinds } = entries[keys.indexOf(key)].lesson;
    return {
      key,
      name,
      kinds,
      cells: cells.flatMap(({ group, places }) => {
        const own = places.filter((place) => keys[place] === key);
        return own.length > 0 ? [cellOf(group, own, entries)] : [];
      }),
    };
  });
}

let collator: Intl.Collator | undefined;

/** Names that differ in their case alone are two subjects here, so it counts. */
function byNameAndKinds(a: Subject, b: Subject) {
  collator ??= new Intl.Collator("de", { numeric: true });
  return (
    collator.compare(a.name, b.name) || collator.compare(kindsOf(a), kindsOf(b))
  );
}

export const kindsOf = ({ kinds }: Pick<Subject, "kinds">) => kinds.join(", ");

/** A subject in the view of a category: its other categories count, but only these cells are shown. */
export interface Listed extends Subject {
  shown: Cell[];
}

export function listed({ size }: Category, entries: Entry[]): Listed[] {
  const all = treeOf(entries).flatMap(({ cells }) => cells);
  return subjectsOf(all, entries)
    .map((subject) => ({
      ...subject,
      shown: subject.cells.filter(
        ({ group }) => (group?.category ?? null) === size,
      ),
    }))
    .filter(({ shown }) => shown.length > 0)
    .sort(byNameAndKinds);
}

export function found(subjects: Listed[], search: string) {
  const isWanted = searched(search);
  return subjects.filter((subject) =>
    isWanted(`${subject.name} ${kindsOf(subject)}`),
  );
}

export const isUsed = ({ share }: Cell) => share !== "none";

/** The classes without a group are none. */
export const groupsOf = ({ cells }: Pick<Subject, "cells">): Group[] =>
  cells.flatMap(({ group }) => group ?? []);

export const groupsOn = ({ cells }: Pick<Subject, "cells">) =>
  groupsOf({ cells: cells.filter(isUsed) });

/** What is to be said about a subject: one group counts, and it needs one. */
export function problemOf(subject: Subject) {
  if (groupsOf(subject).length === 0) return;
  if (groupsOn(subject).length > 1) return "severalGroupsPicked";
  return subject.cells.some(isUsed) ? undefined : "everyClassOff";
}

const joined = (...parts: (string | undefined)[]) =>
  parts.filter(Boolean).join(" · ");

/** How much a line says: the start, the end too, all dates */
type Detail = 0 | 1 | 2;

function lineWith(detail: Detail, { when }: Lesson, say: SayLate) {
  const clock = (slot: Slot) =>
    detail > 0 ? timesText(slot) : clockText(slot.start);
  if (when.rhythm !== "I")
    return joined(
      `${columnText(when.column, say)} ${clock(when)}`,
      rhythmInBlock(when.rhythm, say)?.long,
      when.room,
    );
  const [first, ...later] = when.dates.toSorted(byTime);
  const count = when.dates.length;
  const start = `${dateWithWeekday(first.day, say)} ${clock(first)}`;
  return joined(
    count > 1 ? say("dateCountFrom", { count, start }) : start,
    first.room,
    ...(detail > 1
      ? later.flatMap((date) => [
          `${dateText(date.day, say)} ${clock(date)}`,
          date.room,
        ])
      : []),
  );
}

/**
 * "Mo 08:00 · gerade KW · KA.101", "3 Termine ab Sa., 24.10. 08:00 · KA.101". It says more only where one of `others`,
 * beside which it stands, would read the same.
 */
export function lineOf(lesson: Lesson, say: SayLate, others: Lesson[] = []) {
  const reads = (detail: Detail, one: Lesson) => lineWith(detail, one, say);
  const different = others.filter(
    (other) => reads(2, other) !== reads(2, lesson),
  );
  const isAlone = (detail: Detail) =>
    different.every((other) => reads(detail, other) !== reads(detail, lesson));
  return reads(isAlone(0) ? 0 : isAlone(1) ? 1 : 2, lesson);
}
