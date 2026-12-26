import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Day } from "~/lib/days";
import { rhythmInBlock } from "~/lib/grid/texts";
import type { SemesterEvent } from "~/lib/model/semester";
import { whenIn } from "~/lib/model/testing";
import { sayTime } from "~/lib/testing";
import {
  dateText,
  dateWithDay,
  dateWithWeekday,
  dayOfMonth,
  relativeWeek,
  weekNumber,
  weekRange,
} from "./labels";
import { occurrencesIn, weekOf } from "./occurrences";
import { momentAt } from "./testing";
import { eventNote, isRunning, rhythmText, whenText } from "./when";

const inBoth = <T>(of: (language: "de" | "en") => T) => ({
  de: of("de"),
  en: of("en"),
});

describe("dates", () => {
  it.each(reference<{ date: Day }, unknown>("time-date-labels").cases)(
    "$name",
    ({ given: { date }, expected }) =>
      expect(
        inBoth((language) => ({
          withWeekday: dateWithWeekday(date, sayTime[language]),
          withDay: dateWithDay(date, sayTime[language]),
          short: dateText(date, sayTime[language]),
          dayOnly: dayOfMonth(date),
        })),
      ).toEqual(expected),
  );
});

describe("weeks", () => {
  it.each(
    reference<{ monday: Day; now: string }, unknown>("time-week-labels").cases,
  )("$name", ({ given: { monday, now }, expected }) =>
    expect(
      inBoth((language) => ({
        relative: relativeWeek(monday, momentAt(now).day, sayTime[language]),
        number: weekNumber(monday, sayTime[language]),
        range: weekRange(monday, sayTime[language]),
      })),
    ).toEqual(expected),
  );
});

describe("when a class meets", () => {
  it.each(reference<{ repeat: unknown }, unknown>("time-class-labels").cases)(
    "$name",
    ({ given: { repeat }, expected }) => {
      const when = whenIn(repeat);
      expect(
        inBoth((language) => {
          const inBlock = rhythmInBlock(when.rhythm, sayTime[language]);
          return {
            when: whenText(when, sayTime[language]),
            rhythm: rhythmText(when.rhythm, sayTime[language]),
            rhythmInBlock: inBlock?.long ?? null,
            rhythmInNarrowBlock: inBlock?.short ?? null,
          };
        }),
      ).toEqual(expected);
    },
  );
});

it.each(
  reference<{ repeat: unknown; monday: Day; now: string }, boolean>(
    "time-running",
  ).cases,
)("running: $name", ({ given: { repeat, monday, now }, expected }) => {
  const [{ day, ...times }] = occurrencesIn(
    weekOf(monday, null),
    whenIn(repeat),
  );
  expect(isRunning({ ...times, dates: day ? [day] : [] }, momentAt(now))).toBe(
    expected,
  );
});

it.each(
  reference<SemesterEvent, { de: string; en: string }>("time-event-notes")
    .cases,
)("events: $name", ({ given, expected }) => {
  // Kinds of blanks and dashes are the browser's.
  const plain = (text: string) =>
    text.replace(/\s/g, " ").replace(/ ?– ?/g, "–");
  expect(
    inBoth((language) => plain(eventNote(given, language, sayTime[language]))),
  ).toEqual(inBoth((language) => plain(expected[language])));
});
