import type { Moment } from "~/lib/days";
import type { Module } from "~/lib/model/degree-programs";
import type { Lesson } from "~/lib/model/lesson";
import type { Language } from "~/lib/ohmtools/language";
import { dateWithWeekday, timesText } from "~/lib/time/labels";
import type { SayLate } from "~/lib/time/say";
import { isRunning, rhythmText, whenText } from "~/lib/time/when";
import type { Meeting } from "./grid";

/** "Mathematik 3 / B": what `TEG/B` has more than the module `TEG` stays. Without a module its short name */
export const nameInFull = (
  { name }: Pick<Lesson, "name">,
  module: Pick<Module, "code" | "name"> | undefined,
  language: Language,
) =>
  module
    ? [
        module.name[language],
        ...name
          .normalize("NFC")
          .slice(module.code.normalize("NFC").length)
          .split("/"),
      ]
        .filter(Boolean)
        .join(" / ")
    : name;

/** "Mo 08:00–09:30"; of single dates those that the block stands for: "Do., 22.10., Do., 29.10. 10:00–12:00" */
export function whenOf(meeting: Meeting, say: SayLate) {
  const { lesson, dates } = meeting;
  if (lesson.when.rhythm !== "I") return whenText(lesson.when, say);
  const days = dates.map((day) => dateWithWeekday(day, say)).join(", ");
  return `${days} ${timesText(meeting)}`;
}

/** "Ungerade Kalenderwochen · läuft gerade". Without `now` it says nothing of just now. */
export const rhythmOf = (meeting: Meeting, now: Moment | null, say: SayLate) =>
  [
    rhythmText(meeting.lesson.when.rhythm, say),
    now && isRunning(meeting, now) && say("running"),
  ]
    .filter(Boolean)
    .join(" · ");
