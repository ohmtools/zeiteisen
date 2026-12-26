import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Both } from "~/lib/language";
import { storedModules } from "~/lib/model/degree-programs";
import { storedLesson } from "~/lib/model/lesson";
import { lesson } from "~/lib/model/testing";
import { storedLocations } from "~/lib/model/locations";
import { sayModel } from "~/lib/testing";
import {
  backwardEvents,
  readLocations,
  readModules,
  readSemester,
  readTimetable,
} from "./own-files";
import { messageOfRefusal, type Reading, type Refusal } from "./reading";

interface File {
  file: string;
  text: string;
}

type Refused = {
  refused: Both & {
    problems?: (Partial<Both> & { at?: string; more?: number })[];
  };
};

/** The words are compared where they are the app's own, else only the places. */
function expectRefusal(file: string, refusal: Refusal, { refused }: Refused) {
  const problems = refused.problems ?? [];
  for (const language of ["de", "en"] as const) {
    const { text, details } = messageOfRefusal(
      file,
      refusal,
      sayModel[language],
    );
    expect(text).toBe(`${file}: ${refused[language]}`);
    const lines = details ? details.split(" · ") : [];
    expect(lines).toHaveLength(problems.length);
    for (const [i, { at, more, [language]: words }] of problems.entries())
      if (more) expect(lines[i]).toContain(` ${more} `);
      else {
        expect(refusal.problems[i].at).toBe(at);
        if (words) expect(lines[i]).toBe(`${at}: ${words}`);
      }
  }
}

function check<T>(
  { file }: File,
  reading: Reading<T>,
  expected: Refused | object,
  stored: (value: T) => unknown,
) {
  if ("refused" in expected) {
    if ("value" in reading) throw new Error("It was taken.");
    expectRefusal(file, reading.refusal, expected as Refused);
  } else {
    if ("refusal" in reading) throw new Error("It was refused.");
    expect(JSON.parse(JSON.stringify(stored(reading.value)))).toStrictEqual(
      expected,
    );
  }
}

describe("a timetable", () => {
  it.each(reference<File, object>("model-timetable-files").cases)(
    "$name",
    ({ given, expected }) =>
      check(
        given,
        readTimetable(given.file, given.text, "Neuer Stundenplan"),
        expected,
        ({ name, lessons }) => ({ name, classes: lessons.map(storedLesson) }),
      ),
  );
});

describe("semester dates", () => {
  it.each(
    reference<File, Refused | { data: object; backward?: object }>(
      "model-dates-files",
    ).cases,
  )("$name", ({ given, expected }) =>
    check(given, readSemester(given.text), expected, (semester) => {
      const [de, en] = (["de", "en"] as const).map((language) =>
        backwardEvents(semester, language, sayModel[language]),
      );
      return { data: semester, ...(de.length && { backward: { de, en } }) };
    }),
  );
});

describe("locations", () => {
  it.each(reference<File, object>("model-locations-files").cases)(
    "$name",
    ({ given, expected }) =>
      check(given, readLocations(given.text), expected, (locations) => ({
        data: storedLocations(locations),
      })),
  );
});

describe("a degree program", () => {
  it.each(reference<File, object>("model-degree-files").cases)(
    "$name",
    ({ given, expected }) =>
      check(given, readModules(given.text), expected, (modules) => ({
        data: storedModules(modules),
      })),
  );
});

describe("a problem is told in words", () => {
  const LESSON = {
    repeat: {
      type: "A",
      day: "monday",
      startTime: { hour: 8, minute: 0 },
      endTime: { hour: 9, minute: 30 },
    },
    name: "MA3",
    kind: ["SU"],
  };

  it.each<[given: object, de: string, en: string]>([
    [{ name: undefined }, "[0].name: fehlt", "[0].name: is missing"],
    [
      { note: 5 },
      '[0] ("MA3").note: muss vom Typ string sein',
      '[0] ("MA3").note: must be of type string',
    ],
    [
      { onDemand: "x" },
      '[0] ("MA3").onDemand: muss vom Typ boolean sein',
      '[0] ("MA3").onDemand: must be of type boolean',
    ],
    [
      { kind: "SU" },
      '[0] ("MA3").kind: muss vom Typ array sein',
      '[0] ("MA3").kind: must be of type array',
    ],
    [
      { kind: ["SU", "su"] },
      '[0] ("MA3").kind[1]: kann nur SU, Pr, Ue, Tu, S, WF sein',
      '[0] ("MA3").kind[1]: can only be SU, Pr, Ue, Tu, S, WF',
    ],
    [
      { kind: [] },
      '[0] ("MA3").kind: darf nicht leer sein',
      '[0] ("MA3").kind: must not be empty',
    ],
    [
      { repeat: "A" },
      '[0] ("MA3").repeat: muss vom Typ object sein',
      '[0] ("MA3").repeat: must be of type object',
    ],
    [
      { repeat: { ...LESSON.repeat, type: "B" } },
      '[0] ("MA3").repeat.type: kann nur A, G, U, G1, G2, U1, U2, SH1, SH2, I sein',
      '[0] ("MA3").repeat.type: can only be A, G, U, G1, G2, U1, U2, SH1, SH2, I',
    ],
    [
      { repeat: { ...LESSON.repeat, type: undefined } },
      '[0] ("MA3").repeat.type: fehlt',
      '[0] ("MA3").repeat.type: is missing',
    ],
    [
      { group: [] },
      '[0] ("MA3").group: muss vom Typ object sein',
      '[0] ("MA3").group: must be of type object',
    ],
    [
      { group: { category: 2.5, index: 0 } },
      '[0] ("MA3").group.category: muss vom Typ integer sein · [0] ("MA3").group.index: muss mindestens 1 sein',
      '[0] ("MA3").group.category: must be of type integer · [0] ("MA3").group.index: must be at least 1',
    ],
    [
      { group: { category: 100, index: 1 } },
      '[0] ("MA3").group.category: darf höchstens 99 sein',
      '[0] ("MA3").group.category: must be at most 99',
    ],
    [
      {
        repeat: {
          type: "I",
          dates: [{ ...LESSON.repeat, date: "2026-02-30" }],
        },
      },
      '[0] ("MA3").repeat.dates[0].date: muss ein Datum sein, das es gibt, wie 2026-10-27',
      '[0] ("MA3").repeat.dates[0].date: must be a date that exists, like 2026-10-27',
    ],
  ])("%j", (given, de, en) => {
    const text = JSON.stringify([{ ...LESSON, ...given }]);
    const reading = readTimetable("a.timetable", text, "");
    if ("value" in reading) throw new Error("It was taken.");
    const { refusal } = reading;
    expect(messageOfRefusal("a", refusal, sayModel.de).details).toBe(de);
    expect(messageOfRefusal("a", refusal, sayModel.en).details).toBe(en);
  });

  it("an address and a number", () => {
    const location = readLocations(
      '{"locations":[{"code":"KA","siteUrl":"x"}]}',
    );
    const modules = readModules('{"subjects":[{"sws":{"lecture":"4"}}]}');
    if ("value" in location || "value" in modules) throw new Error("Taken.");
    expect(messageOfRefusal("a", location.refusal, sayModel.de).details).toBe(
      "locations[0].siteUrl: muss eine Adresse mit http:// oder https:// sein",
    );
    expect(
      messageOfRefusal("a", modules.refusal, sayModel.en).details,
    ).toContain("subjects[0].sws.lecture: must be of type number · ");
  });
});

it("a timetable with an endless text is judged, too", () => {
  const long = lesson("MA3", { note: "x".repeat(10_000_000) });
  const text = JSON.stringify([storedLesson(long)]);
  expect(() => readTimetable("Lang.timetable", text, "")).not.toThrow();
});
