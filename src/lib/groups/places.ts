import type { Group } from "~/lib/model/groups";
import type { Lesson } from "~/lib/model/lesson";
import type { Timetable } from "~/lib/model/profile";
import { groupKey } from "./keys";

/** A category of a timetable; `null`: its classes without a group */
export interface CategoryPlace {
  timetable: string;
  size: number | null;
}

/** A group of a timetable; without one: its classes without a group */
export interface GroupPlace {
  timetable: string;
  group: Group | undefined;
}

const sizeOf = ({ group }: Pick<Lesson, "group">) => group?.category ?? null;

/** Whether one of these timetables has classes in the category */
export const isStillThere = (place: CategoryPlace, timetables: Timetable[]) =>
  timetables.some(
    ({ name, entries }) =>
      name === place.timetable &&
      entries.some(({ lesson }) => sizeOf(lesson) === place.size),
  );

/** Whether a class of the grid is one of the group or the category */
export const isPartOf = (
  { timetable, lesson }: { timetable: string; lesson: Lesson },
  place: GroupPlace | CategoryPlace,
) =>
  timetable === place.timetable &&
  ("size" in place
    ? sizeOf(lesson) === place.size
    : groupKey(lesson) === groupKey(place));
