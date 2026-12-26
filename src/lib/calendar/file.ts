import type { SavedFile } from "~/lib/files/saved";
import { repaired } from "~/lib/model/naming";
import type { Profile } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import type { SayLate } from "~/lib/time/say";
import { entriesOf } from "./entries";
import type { Period } from "./period";
import { writtenCalendar, writtenEntry } from "./written";

export interface CalendarFile extends SavedFile {
  /** How many entries it holds */
  count: number;
}

/** In milliseconds: longer, and the page does not answer a press. */
const LONGEST_WORK = 30;

const pause = () => new Promise((resume) => setTimeout(resume));

/** `null`: nothing in this period. Ends with an error where so many entries do not fit into a text. */
export async function calendarFile(
  profile: Profile,
  semester: Semester | null,
  period: Period,
  say: SayLate,
): Promise<CalendarFile | null> {
  const now = Temporal.Now.instant();
  const entries: string[] = [];
  let begin = performance.now();
  for (const entry of entriesOf(profile, semester, period, say)) {
    entries.push(writtenEntry(entry, now));
    if (performance.now() - begin > LONGEST_WORK) {
      await pause();
      begin = performance.now();
    }
  }
  if (!entries.length) return null;
  return {
    name: `${repaired(profile.name) || "profile"}.ics`,
    text: writtenCalendar(profile.name, entries),
    count: entries.length,
  };
}
