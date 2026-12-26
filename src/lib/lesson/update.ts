import { rhythmInBlock } from "~/lib/grid/texts";
import type { CatalogFile } from "~/lib/model/catalog";
import { writtenGroup } from "~/lib/model/groups";
import { hashOf } from "~/lib/model/hash";
import type { Lesson } from "~/lib/model/lesson";
import type { Timetable } from "~/lib/model/profile";
import type { Change } from "~/lib/profiles/held";
import { timetableIn, withTimetable } from "~/lib/profiles/timetables";
import type { SayLate } from "~/lib/time/say";
import { whenText } from "~/lib/time/when";
import { refusing, updated, updateFor } from "~/lib/updates";

/** Whether it can still be taken or refused, also when the catalog cannot be asked any more */
export const isOpenFor = (timetable: Timetable, file: CatalogFile) =>
  updateFor(timetable, hashOf(timetable.entries.map(({ lesson }) => lesson)), {
    version: 1,
    files: [file],
  }) !== undefined;

const withUpdate =
  (
    name: string,
    file: CatalogFile,
    next: (timetable: Timetable) => Timetable,
  ): Change =>
  (profile) => {
    const timetable = timetableIn(profile, name);
    return timetable && isOpenFor(timetable, file)
      ? withTimetable(profile, timetable, next(timetable))
      : profile;
  };

export const updateTaken = (
  timetable: string,
  file: CatalogFile,
  lessons: Lesson[],
) => withUpdate(timetable, file, (now) => updated(now, lessons));

export const updateRefused = (timetable: string, file: CatalogFile) =>
  withUpdate(timetable, file, (now) => refusing(now, file));

/** "MA3:Ue:2.1 · Mo 08:00–09:30 · G1" */
export const lineOf = (
  { name, kinds, group, when }: Lesson,
  say: SayLate,
): string =>
  [
    [name, kinds.join(","), ...(group ? [writtenGroup(group)] : [])].join(":"),
    whenText(when, say),
    rhythmInBlock(when.rhythm, say)?.long,
  ]
    .filter(Boolean)
    .join(" · ");
