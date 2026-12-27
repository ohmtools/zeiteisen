import { writtenGroup } from "~/lib/model/groups";
import type { Lesson } from "~/lib/model/lesson";
import { composed } from "~/lib/model/names";

/** Tells the groups of a timetable apart; `""`: the classes without one */
export const groupKey = ({ group }: Pick<Lesson, "group">) =>
  group ? writtenGroup(group) : "";

/** Tells its subjects apart: the same name and the same kinds in the same order */
export const subjectKey = ({ name, kinds }: Pick<Lesson, "name" | "kinds">) =>
  `${kinds.join()} ${composed(name)}`;
