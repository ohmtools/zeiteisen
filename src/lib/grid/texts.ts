import { writtenGroup } from "~/lib/model/groups";
import type { Column, Kind, Lesson, Rhythm } from "~/lib/model/lesson";
import { columnText, dateWithWeekday, timesText } from "~/lib/time/labels";
import type { SayTime } from "~/lib/time/say";
import type { Meeting } from "./grid";
import type { Block } from "./lanes";

/** Of several kinds the first of these gives the colour. */
const COLOURS: Kind[] = ["Pr", "Ue", "Tu", "S", "WF", "SU"];

export const colourOf = (kinds: Kind[]) =>
  COLOURS.find((kind) => kinds.includes(kind))!;

/** A half of the semester, and nobody has said when the second one begins */
export const isUnclear = ({ when: { rhythm } }: Lesson) =>
  rhythm === "SH1" || rhythm === "SH2";

/** "SU, Ue · 2.1" */
export const kindsText = ({ kinds, group }: Pick<Lesson, "kinds" | "group">) =>
  [kinds.join(", "), group && writtenGroup(group)].filter(Boolean).join(" · ");

/** "gerade KW", in a narrow block "gerade"; `null` for every week and single dates */
export function rhythmInBlock(rhythm: Rhythm, say: SayTime) {
  switch (rhythm) {
    case "A":
    case "I":
      return null;
    case "G":
      return {
        long: say("evenWeeksInBlock"),
        short: say("evenWeeksInNarrowBlock"),
      };
    case "U":
      return {
        long: say("oddWeeksInBlock"),
        short: say("oddWeeksInNarrowBlock"),
      };
    default:
      return { long: rhythm, short: rhythm };
  }
}

/** "Mo", "Mi., 21.10.", "3 Termine"; nothing for a weekly class on "other" */
function dayText({ lesson: { when }, dates }: Meeting, say: SayTime) {
  if (when.rhythm === "I")
    return dates.length > 1
      ? say("dateCount", { count: dates.length })
      : dateWithWeekday(dates[0], say);
  return when.column === "other" ? null : columnText(when.column, say);
}

/** The lines that a class has under "Sonstige" alone: day or date, if there is one, and times */
export const linesUnderOther = (meeting: Meeting, say: SayTime) =>
  [dayText(meeting, say), timesText(meeting)].filter((line) => line !== null);

/** What a screen reader says after all that is written: the eye reads day and times from the place. */
export function hiddenText(meeting: Meeting, say: SayTime, isInNotes: boolean) {
  return [
    ...(meeting.column === "other" ? [] : linesUnderOther(meeting, say)),
    meeting.timetable,
    ...(isInNotes ? [say("mentionedInNotes")] : []),
  ].join(", ");
}

/** The names that a collected block has room for, and how many more there are; with 0 its last line says the kinds. */
export function collectedNames(names: string[], lines: number) {
  const room = Math.max(1, lines - 1);
  return names.length <= room
    ? { names, more: 0 }
    : { names: names.slice(0, room - 1), more: names.length - room + 1 };
}

/** "Mehrere Termine, Mo, 08:00–11:00: MA3, PHY" */
export const collectedText = (
  { meetings, ...times }: Block<Meeting>,
  say: SayTime,
) =>
  say("collectedClasses", {
    when: `${columnText(meetings[0].column, say)}, ${timesText(times)}`,
    subjects: meetings.map(({ lesson }) => lesson.name).join(", "),
  });

/** "Ganztägig: Do, Fr" */
export const allDayTitle = (columns: Column[], say: SayTime) =>
  say("allDayTitle", {
    days: columns.map((column) => columnText(column, say)).join(", "),
  });
