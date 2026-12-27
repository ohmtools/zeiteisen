import { addDays, type Day, daysBetween, mondayOf } from "~/lib/days";
import { writtenGroup } from "~/lib/model/groups";
import { hashOfRaw } from "~/lib/model/hash";
import type { Lesson } from "~/lib/model/lesson";
import { eachTextOnce } from "~/lib/model/names";
import type { Profile, Timetable } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { occurrencesIn, weekOf } from "~/lib/time/occurrences";
import type { SayLate } from "~/lib/time/say";
import { rhythmText } from "~/lib/time/when";
import { inBerlin } from "./berlin";
import type { Period } from "./period";

export interface CalendarEntry {
  uid: string;
  title: string;
  start: Temporal.Instant;
  end: Temporal.Instant;
  description: string;
  room: string;
}

const titleOf = ({ name, kinds }: Lesson) => `${name} (${kinds.join()})`;

/** [format] */
const classInUid = ({ name, kinds, group }: Lesson) =>
  [name, kinds.join(), ...(group ? [writtenGroup(group)] : [])].join(":");

/** [format] `2026-10-7` */
const dayInUid = (day: Day) => day.split("-").map(Number).join("-");

/** Every class on every of its dates, by timetable, week, class and date */
export function* entriesOf(
  profile: Profile,
  semester: Semester | null,
  { from, to }: Period,
  say: SayLate,
): Generator<CalendarEntry> {
  const timesUsed = new Map<string, number>();
  /** [format] By it, importing again finds the entry: another room or end changes nothing. */
  const uidOf = (parts: (string | number)[]) => {
    const hash = hashOfRaw([profile.name, ...parts]);
    const times = timesUsed.get(hash) ?? 0;
    timesUsed.set(hash, times + 1);
    return `${times ? `${times}-` : ""}${hash}@zeiteisen`;
  };

  // Many classes begin at the same time, and a time zone is slow.
  const instants = new Map<string, Temporal.Instant>();
  const instantOf = (day: Day, minutes: number) => {
    const key = `${day} ${minutes}`;
    const instant = instants.get(key) ?? inBerlin(day, minutes);
    instants.set(key, instant);
    return instant;
  };

  const monday = mondayOf(from);
  const weeks = Math.floor(daysBetween(monday, to) / 7) + 1;
  for (const { name, entries } of profile.timetables) {
    const lessons = entries.flatMap(({ lesson, isOn }) =>
      isOn ? [lesson] : [],
    );
    for (let i = 0; i < weeks; i++) {
      const week = weekOf(addDays(monday, i * 7), semester);
      for (const lesson of lessons)
        for (const { day, start, end, room, lecturer } of occurrencesIn(
          week,
          lesson.when,
        )) {
          if (!day || day < from || to < day) continue;
          const { group, when } = lesson;
          const [begins, ends] = [instantOf(day, start), instantOf(day, end)];
          const description = [
            group && say("groupNamed", { group: writtenGroup(group) }),
            lecturer,
            rhythmText(when.rhythm, say),
          ];
          yield {
            uid: uidOf([
              name,
              classInUid(lesson),
              dayInUid(day),
              Math.floor(start / 60),
              start % 60,
            ]),
            title: `${titleOf(lesson)} · ${name}`,
            start: begins,
            // In the night that summer time begins, a start it leaves out moves on, past an end that stays.
            end:
              ends.epochMilliseconds > begins.epochMilliseconds
                ? ends
                : begins.add({ minutes: end - start }),
            description: description.filter(Boolean).join("\n"),
            room,
          };
        }
    }
  }
}

/** Classes that no calendar file can hold, as they repeat without a weekday; each once */
export const undatedIn = (timetables: Timetable[]) =>
  eachTextOnce(
    timetables
      .flatMap(({ entries }) => entries)
      .filter(
        ({ isOn, lesson: { when } }) =>
          isOn && when.rhythm !== "I" && when.column === "other",
      )
      .map(({ lesson }) => titleOf(lesson)),
  );

const MOST_NAMED = 5;

/** "SAT (SU), SAT (Pr)", from the sixth on "… 2 weitere" */
export function undatedText(titles: string[], say: SayLate) {
  const more = titles.length - MOST_NAMED;
  return [
    ...titles.slice(0, MOST_NAMED),
    ...(more > 0 ? [say("calendarUndatedMore", { count: more })] : []),
  ].join(", ");
}
