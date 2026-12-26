import { rhythmInBlock } from "~/lib/grid/texts";
import type { Kind, Lesson } from "~/lib/model/lesson";
import type { Entry } from "~/lib/model/profile";
import { clockText, columnText, dateWithWeekday } from "~/lib/time/labels";
import type { SayLate } from "~/lib/time/say";
import { subjectKey } from "./keys";
import { type Category, type Cell, cellOf } from "./tree";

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

export const listed = (category: Category, entries: Entry[]) =>
  subjectsOf(category.cells, entries).sort(byNameAndKinds);

export function found(subjects: Subject[], search: string) {
  const wanted = search.trim().toLowerCase();
  return subjects.filter((subject) =>
    `${subject.name} ${kindsOf(subject)}`.toLowerCase().includes(wanted),
  );
}

/** A group with a class on */
export const isUsed = ({ share }: Cell) => share !== "none";

/** What is to be said about a subject: one group counts, and it needs one. */
export function problemOf({ cells }: Subject) {
  if (!cells.some(({ group }) => group)) return;
  const used = cells.filter(isUsed).length;
  if (used > 1) return "severalGroupsPicked";
  return used === 0 ? "everyClassOff" : undefined;
}

const joined = (...parts: (string | undefined)[]) =>
  parts.filter(Boolean).join(" · ");

/** "Mo 08:00 · gerade KW · KA.101", "3 Termine ab Sa., 24.10. 08:00 · KA.101" */
export function lineOf({ when }: Lesson, say: SayLate) {
  if (when.rhythm !== "I")
    return joined(
      `${columnText(when.column, say)} ${clockText(when.start)}`,
      rhythmInBlock(when.rhythm, say)?.long,
      when.room,
    );
  const [first] = when.dates.toSorted(
    (a, b) => a.day.localeCompare(b.day) || a.start - b.start,
  );
  const count = when.dates.length;
  const start = `${dateWithWeekday(first.day, say)} ${clockText(first.start)}`;
  return joined(
    count > 1 ? say("dateCountFrom", { count, start }) : start,
    first.room,
  );
}
