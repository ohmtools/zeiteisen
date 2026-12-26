import { type Lesson, sameLesson } from "./model/lesson";
import type { Profile } from "./model/profile";

/** What a popup is about */
export interface About {
  profile: string;
  timetable?: string;
  /** In the timetable's list, and what stood there as the popup opened */
  entry?: { place: number; lesson: Lesson };
  /** It would change it: a lock takes it away, too. */
  isChange?: boolean;
}

/** Another tab may rename, remove or lock it at any time. */
export function isStillThere(about: About, profiles: Profile[]): boolean {
  const profile = profiles.find(({ name }) => name === about.profile);
  if (!profile || (about.isChange && profile.isLocked)) return false;
  if (about.timetable === undefined) return true;
  const timetable = profile.timetables.find(
    ({ name }) => name === about.timetable,
  );
  if (!timetable || !about.entry) return timetable !== undefined;
  const { place, lesson } = about.entry;
  const found = timetable.entries[place]?.lesson;
  return found !== undefined && sameLesson(found, lesson);
}
