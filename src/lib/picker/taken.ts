import { withoutMemory } from "~/lib/groups/memory";
import type { CatalogFile } from "~/lib/model/catalog";
import type { Lesson } from "~/lib/model/lesson";
import { repaired } from "~/lib/model/naming";
import type { Timetable } from "~/lib/model/profile";
import { emptyTimetable } from "~/lib/profiles/steps";
import type { Choice } from "./choices";

type LessonsOf = (file: CatalogFile) => Promise<Lesson[] | undefined>;

/** The lessons of a file and of the catalog are on, a copy keeps its choice. */
async function timetableOf(
  choice: Choice,
  lessonsOf: LessonsOf,
  nameless: string,
): Promise<Timetable | undefined> {
  const name = repaired(choice.name) || nameless;
  if (choice.kind === "profile") {
    const { timetable } = choice;
    return { ...timetable, name, entries: withoutMemory(timetable.entries) };
  }
  const empty = emptyTimetable(name);
  if (choice.kind === "empty") return empty;
  const lessons =
    choice.kind === "file"
      ? choice.lessons
      : await lessonsOf(choice.offer.file);
  return (
    lessons && {
      ...empty,
      ...(choice.kind === "catalog" && { origin: choice.offer.origin }),
      entries: lessons.map((lesson) => ({ lesson, isOn: true })),
    }
  );
}

/** What the picked ones become in a profile. `failed`: the paths of those that the catalog did not send */
export async function takenFrom(
  choices: Choice[],
  lessonsOf: LessonsOf,
  nameless: string,
) {
  const all = await Promise.all(
    choices.map((choice) => timetableOf(choice, lessonsOf, nameless)),
  );
  return {
    timetables: all.flatMap((timetable) => timetable ?? []),
    failed: choices.flatMap((choice, i) =>
      choice.kind === "catalog" && !all[i] ? [choice.offer.origin.path] : [],
    ),
  };
}
