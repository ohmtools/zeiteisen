import type { Day } from "~/lib/days";
import { storedLesson } from "~/lib/model/lesson";
import { repaired } from "~/lib/model/naming";
import {
  type Profile,
  storedTimetable,
  type Timetable,
} from "~/lib/model/profile";
import { type Backup, writtenBackup } from "./backup";

/** A file as the user saves it */
export interface SavedFile {
  name: string;
  text: string;
}

export const fileName = (name: string, ending: string) =>
  `${repaired(name) || "profile"}.${ending}`;

const inFile = (value: unknown) => JSON.stringify(value, null, 2);

/** [format] Without what is on */
export const timetableFile = ({ name, entries }: Timetable): SavedFile => ({
  name: fileName(name, "timetable"),
  text: inFile(entries.map(({ lesson }) => storedLesson(lesson))),
});

/** [format] Without what the user has refused */
export const profileFile = ({ name, timetables }: Profile): SavedFile => ({
  name: fileName(name, "profile"),
  text: inFile(
    timetables.map((timetable) => {
      const { name, origin, subjects } = storedTimetable(timetable);
      return { name, origin, subjects };
    }),
  ),
});

/** `today`: where the user is */
export const backupFile = (backup: Backup, today: Day): SavedFile => ({
  name: `zeiteisen-${today}.backup`,
  text: writtenBackup(backup),
});
