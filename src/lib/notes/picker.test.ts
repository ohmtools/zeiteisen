import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Day } from "~/lib/days";
import { read } from "~/lib/model/checks";
import { ModulesSchema } from "~/lib/model/degree-programs";
import type { Lesson } from "~/lib/model/lesson";
import type { Semester } from "~/lib/model/semester";
import { lesson, profile, timetable } from "~/lib/model/testing";
import { moduleOf } from "~/lib/modules";
import { KIND_NAMES } from "~/lib/grid/kinds";
import type { Language } from "~/lib/ohmtools/language";
import details from "~/lib/texts/details.json";
import { clockText } from "~/lib/time/labels";
import { createDates } from "./dates";
import { datesNamed, heldIn } from "./leads";
import { labelOf } from "./link";
import { labelFor } from "./means";
import {
  byMonth,
  captionOf,
  datesOf,
  linksFor,
  monthText,
  type Offer,
  offersOf,
  pickOf,
  type Row,
  search,
} from "./picker";
import { classLinksIn, linesOf } from "./read";
import { placeName, planOf, say, SEMESTER } from "./testing";

interface Given {
  plan: string;
  query: string;
  today: Day;
  degrees?: boolean;
  dates?: Semester | null;
}
interface Expected {
  rows: string[];
  rowsInEnglish?: string[];
  caption: Record<Language, string>;
}

const { cases, degrees, picked, calendars } = reference<Given, Expected>(
  "notes-picker",
);
const programs = Object.entries(degrees as object).map(([name, stored]) => ({
  name,
  modules: read(ModulesSchema, stored)!,
}));

function offersIn(
  language: Language,
  { plan, today, degrees, dates = SEMESTER }: Omit<Given, "query">,
) {
  const namesOf = (lesson: Lesson) => [
    ...lesson.kinds.map((kind) => details[KIND_NAMES[kind]][language]),
    (degrees && moduleOf(lesson, programs)?.name[language]) || "",
  ];
  return offersOf(planOf(plan)[0], createDates(dates, today), namesOf);
}

const said = ({ held, date, isExact }: Row) =>
  [
    placeName(held),
    date.day,
    clockText(date.start),
    ...(isExact ? ["exact"] : []),
  ].join(" ");

describe("a search", () => {
  it.each(cases)("$name", ({ given, expected }) => {
    const { rows, rowsInEnglish = rows, caption } = expected;
    for (const [language, expected] of [
      ["de", rows],
      ["en", rowsInEnglish],
    ] as const) {
      const offers = offersIn(language, given);
      const found = search(offers, given.query, given.today);
      expect(found.rows.map(said)).toEqual(expected);
      expect(captionOf(found, offers, say[language])).toBe(caption[language]);
    }
  });

  const rowsFor = (query: string) => {
    const today = "2026-10-25";
    return search(offersIn("de", { plan: "picker", today }), query, today).rows;
  };

  it("knows a week with a space in it, too", () => {
    expect(rowsFor("phy kw 44").map(said)).toEqual([
      "BEI3/4 2026-10-28 14:00 exact",
    ]);
    expect(rowsFor("  CW  44 phy")).toEqual(rowsFor("kw44 phy"));
    expect(rowsFor("kw")).toEqual([]);
  });

  it("knows a day as English and the links write it, too", () => {
    expect(rowsFor("10/26")).not.toEqual([]);
    for (const day of ["10/26", "Mon 10/26", "10/26/2026", "2026-10-26"])
      expect(rowsFor(day)).toEqual(rowsFor("26.10."));
    for (const none of ["26/10", "10/26/", "10/26/26", "2026-10", "2026-02-30"])
      expect(rowsFor(none)).toEqual([]);
  });

  it.each(["Mo., 26.10.", "Mon, 10/26"])(
    "finds a date as the details of a class write it: %s",
    (day) => {
      expect(rowsFor("26.10.")).not.toEqual([]);
      expect(rowsFor(day)).toEqual(rowsFor("26.10."));
    },
  );

  it("takes a day, whatever its weekday", () => {
    expect(rowsFor("di 26.10.")).toEqual(rowsFor("26.10."));
  });
});

/** "BEI3/0 2026-10-26 08:00" */
function picksIn(offers: Offer[], plan: string, picked: string[]) {
  const classes = new Map(
    heldIn(planOf(plan)[0]).map((held) => [placeName(held), held.lesson]),
  );
  return new Set(
    picked.map((one) => {
      const [place, day, time] = one.split(" ");
      const { label } = offers.find(({ held, dates }) => {
        const { name, kinds, group } = classes.get(place)!;
        const { lesson } = held;
        return (
          JSON.stringify([lesson.name, lesson.kinds, lesson.group]) ===
            JSON.stringify([name, kinds, group]) &&
          dates.some(
            (date) => date.day === day && clockText(date.start) === time,
          )
        );
      })!;
      const date = datesOf(offers, label).find(
        (date) => date.day === day && clockText(date.start) === time,
      )!;
      return pickOf(label, date);
    }),
  );
}

type Picked = {
  name: string;
  given: { plan: string; today: Day; picked: string[] };
  expected: string;
}[];

describe("what is picked is written", () => {
  it.each(picked as Picked)("$name", ({ given, expected }) => {
    const offers = offersIn("de", given);
    const picks = picksIn(offers, given.plan, given.picked);
    expect(picks.size).toBe(given.picked.length);
    expect(linksFor(offers, picks)).toBe(expected);
  });

  it("as links that name these dates and no other", () => {
    const today = "2026-10-25";
    const dates = createDates(SEMESTER, today);
    for (const plan of ["picker", "twice a day", "names like links"]) {
      const offers = offersIn("de", { plan, today });
      const labels = new Set(offers.map(({ label }) => label));
      for (const label of labels) {
        const all = datesOf(offers, label).slice(0, 6);
        const lessons = heldIn(planOf(plan)[0])
          .map(({ lesson }) => lesson)
          .filter((lesson) => labelOf(lesson) === label);
        for (let some = 1; some < 2 ** all.length; some++) {
          const picks = new Set(
            all
              .filter((_, i) => some & (2 ** i))
              .map((date) => pickOf(label, date)),
          );
          const links = classLinksIn(linesOf(linksFor(offers, picks)));
          const found = links.flatMap((link) =>
            lessons
              .filter((lesson) => labelFor(link, lesson))
              .flatMap((lesson) => datesNamed(link, lesson, dates))
              .map((date) => pickOf(label, date)),
          );
          expect(new Set(found)).toEqual(picks);
        }
      }
    }
  });
});

it("the search finds an umlaut in two parts, as some files hold it", () => {
  const plan = profile("Plan A", [
    timetable("Eigene", [lesson("Übung".normalize("NFD"))]),
  ]);
  const today = "2026-10-25";
  const offers = offersOf(plan, createDates(SEMESTER, today), () => []);
  expect(offers).toHaveLength(1);
  expect(search(offers, "übung", today).rows).toHaveLength(1);
});

it("a class has all of its dates, however the umlauts of its name are stored", () => {
  const plan = profile("Plan A", [
    timetable("Eigene", [
      lesson("Übung", { column: "monday" }),
      lesson("Übung".normalize("NFD"), { column: "tuesday" }),
    ]),
  ]);
  const offers = offersOf(plan, createDates(SEMESTER, "2026-10-25"), () => []);
  expect(offers).toHaveLength(2);
  const [monday, tuesday] = offers.map(({ dates }) => dates.length);
  expect(datesOf(offers, offers[0].label)).toHaveLength(monday + tuesday);
});

describe("the calendar", () => {
  const plans = calendars as Record<
    string,
    Record<string, Record<Language, string[]>>
  >;
  it.each(Object.entries(plans))("of %s", (plan, expected) => {
    const offers = offersIn("de", { plan, today: "2026-10-25" });
    const labels = [...new Set(offers.map(({ label }) => label))];
    expect(labels).toEqual(Object.keys(expected));
    for (const label of labels)
      for (const language of ["de", "en"] as const)
        expect(
          byMonth(datesOf(offers, label)).map(
            ([month, dates]) =>
              `${monthText(month, language)}: ${dates
                .map(
                  ({ day, start }) =>
                    `${Number(day.slice(8))} ${clockText(start)}`,
                )
                .join(", ")}`,
          ),
        ).toEqual(expected[label][language]);
  });
});

it("of two dates of a class that begin together the one that ends first is offered, as in its details", () => {
  const [long, short] = [
    ["10:00", "WE.001"],
    ["09:30", "KA.5"],
  ].map(([end, room]) => {
    const { when } = lesson("X", {
      days: ["2026-10-24"],
      times: `08:00-${end}`,
      room,
    });
    return when.rhythm === "I" ? when.dates : [];
  });
  for (const dates of [
    [...long, ...short],
    [...short, ...long],
  ]) {
    const x = lesson("X", { when: { rhythm: "I", dates } });
    const plan = profile("Plan A", [timetable("Eigene", [x])]);
    const offers = offersOf(plan, createDates(null, "2026-10-20"), () => []);
    expect(offers[0].dates.map(({ room }) => room)).toEqual(["KA.5"]);
  }
});

it("a class that is called like a weekday is found by its name", () => {
  const plan = profile("Plan A", [
    timetable("Eigene", [
      lesson("SAT", { column: "friday" }),
      lesson("MA3", { column: "monday" }),
    ]),
  ]);
  const today = "2026-10-25";
  const offers = offersOf(plan, createDates(SEMESTER, today), () => []);
  expect(offers).toHaveLength(2);
  const names = search(offers, "sat", today).rows.map(({ label }) => label);
  expect(names).toEqual([expect.stringContaining("SAT")]);
});
