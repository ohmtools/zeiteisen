import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Kind, Lesson } from "~/lib/model/lesson";
import { storedLesson } from "~/lib/model/lesson";
import { lesson, lessonIn, lessonsIn } from "~/lib/model/testing";
import {
  checked,
  formOf,
  kindsInOrder,
  type LessonForm,
  problemsOf,
  programsFor,
  readForm,
} from "./form";
import { formIn, namesOf, type StoredForm } from "./testing";

describe("what stands in the form", () => {
  const { cases } = reference<{ class: unknown }, StoredForm>("classes-open");
  it.each(cases)("$name", ({ given, expected }) =>
    expect(formOf(given.class ? lessonIn(given.class) : undefined)).toEqual(
      formIn(expected),
    ),
  );
});

it("a room with any number of spaces does not stop the form", () => {
  const room = `KA.101${" ".repeat(60_000)}West`;
  const filled = formOf(lesson("MA3", { room }));
  expect(filled.weekly.room).toContain("KA.101");
});

describe("what the filled form is", () => {
  const { cases } = reference<
    StoredForm,
    { class?: unknown; problems?: string[] }
  >("classes-read");
  it.each(cases)("$name", ({ given, expected }) => {
    const { lesson, problems } = readForm(formIn(given));
    expect({
      class: lesson && JSON.parse(JSON.stringify(storedLesson(lesson))),
      problems: problems && namesOf(problems),
    }).toEqual(expected);
  });

  it("leaves out what is absent", () => {
    const { lesson } = readForm(formIn(cases[0].given));
    expect(Object.keys(lesson!)).toEqual([
      "name",
      "kinds",
      "isOnDemand",
      "when",
    ]);
  });
});

describe("the form beside its timetable", () => {
  const { cases } = reference<
    { classes: unknown[]; index: number | null; form: StoredForm },
    { problems: string[]; unchanged: boolean; twice: boolean }
  >("classes-check");
  it.each(cases)("$name", ({ given, expected }) => {
    const { problems, isUnchanged, isThere } = checked(
      formIn(given.form),
      lessonsIn(given.classes),
      given.index ?? undefined,
    );
    expect({
      problems: namesOf(problems),
      unchanged: isUnchanged,
      twice: isThere,
    }).toEqual(expected);
  });
});

it("says where something is wrong", () => {
  const empty = formOf();
  expect(problemsOf({ ...empty, note: "a']" })).toEqual({
    name: "nameMissing",
    "weekly.times": "timesInvalid",
    note: "apostropheRefused",
  });
  const date = { ...empty.weekly, start: "08:00", end: "09:30" };
  expect(
    problemsOf({
      ...empty,
      name: "X",
      rhythm: "I",
      dates: [
        { ...date, day: "2026-10-24" },
        { ...date, day: "", end: "07:00", room: "a',b" },
      ],
    }),
  ).toEqual({
    "1.day": "dateInvalid",
    "1.times": "timesInvalid",
    "1.room": "apostropheRefused",
  });
});

describe("a lesson through the form", () => {
  const slot = { start: 480, end: 570, room: "KA.1", lecturer: "" };
  const lesson = (when: Lesson["when"]): Lesson => ({
    name: "MA3",
    kinds: ["Ue", "SU"],
    group: { category: 2, index: 1 },
    isOnDemand: true,
    note: "Laptop",
    when,
  });
  it.each([
    lesson({ rhythm: "SH2", column: "other", ...slot }),
    lesson({
      rhythm: "I",
      dates: [
        { day: "2026-10-24", ...slot, start: 840, end: 930 },
        { day: "2026-10-24", ...slot },
        { day: "2026-10-31", ...slot },
      ],
    }),
  ])("is the same afterwards: $when.rhythm", (lesson) =>
    expect(readForm(formOf(lesson)).lesson).toEqual(lesson),
  );
});

describe("a lesson of a file with odd texts", () => {
  const slot = { start: 480, end: 570 };
  const weekly: Lesson = {
    name: " MA3\n",
    kinds: ["Ue", "SU", "Ue"],
    degreeProgram: "B-EI ",
    group: { category: 2, index: 1 },
    isOnDemand: false,
    note: "Zeile eins\r\n  Zeile zwei ",
    when: {
      rhythm: "A",
      column: "monday",
      ...slot,
      room: " KA.1",
      lecturer: "A\nB",
    },
  };
  const dated: Lesson = {
    ...weekly,
    note: "",
    when: {
      rhythm: "I",
      dates: [
        { day: "2026-10-24", ...slot, room: "KA.1", lecturer: "" },
        { day: "2026-10-31", ...slot, room: "KA.1 ", lecturer: "A\nB" },
      ],
    },
  };

  it("keeps its words apart in the fields, which hold one line", () => {
    expect(formOf(weekly)).toMatchObject({
      note: "Zeile eins Zeile zwei ",
      weekly: { lecturer: "A B" },
    });
  });

  it.each([weekly, dated])("is the same untouched: $when.rhythm", (lesson) => {
    const form = formOf(lesson);
    expect(readForm(form, lesson).lesson).toEqual(lesson);
    expect(checked(form, [lesson], 0).isUnchanged).toBe(true);
  });

  it.each<[string, Lesson, Partial<LessonForm>, Partial<Lesson>]>([
    ["a checkbox", weekly, { isOnDemand: true }, { isOnDemand: true }],
    [
      "the group",
      dated,
      { group: "2.2" },
      { group: { category: 2, index: 2 } },
    ],
    ["the name", weekly, { name: " MA4 " }, { name: "MA4" }],
    ["the note", weekly, { note: " neu " }, { note: "neu" }],
    ["the note, written into it", dated, { note: "neu " }, { note: "neu" }],
  ])("differs only in what is changed: %s", (_, lesson, change, changed) => {
    const form = { ...formOf(lesson), ...change };
    const { lesson: stored, isUnchanged } = checked(form, [lesson], 0);
    expect(stored).toEqual({ ...lesson, ...changed });
    expect(isUnchanged).toBe(false);
  });

  it("keeps the room of a date whose time is changed", () => {
    const form = formOf(dated);
    const [first, second] = form.dates;
    const dates = [first, { ...second, end: "10:00" }];
    expect(readForm({ ...form, dates }, dated).lesson).toMatchObject({
      when: { dates: [{ room: "KA.1" }, { room: "KA.1 ", lecturer: "A\nB" }] },
    });
  });
});

describe("the order of the kinds", () => {
  const { cases } = reference<{ stored: Kind[]; picked: Kind[] }, Kind[]>(
    "classes-kinds",
  );
  it.each(cases)("$name", ({ given, expected }) =>
    expect(kindsInOrder(given.stored, given.picked)).toEqual(expected),
  );
});

describe("the degree programs to pick", () => {
  const { cases } = reference<{ known: string[]; own: string }, string[]>(
    "classes-programs",
  );
  it.each(cases)("$name", ({ given, expected }) =>
    expect(programsFor(given.known, given.own, "de")).toEqual(expected),
  );
});

it("a class's degree program is not offered twice where its umlauts are stored in two parts", () => {
  const own = "B-ÜT".normalize("NFD");
  expect(programsFor(["B-EI", "B-ÜT"], own, "de")).toHaveLength(2);
});

it("a name of which nothing can be seen is none, as with profiles and timetables", () => {
  const typed = { ...formOf(lesson("MA3")), name: "\u200B\u2060" };
  expect(problemsOf(typed).name).toBe("nameMissing");
});

it("each date keeps its own text of several lines while something else is edited", () => {
  const rooms = ["KA\n1", "KA 1"];
  const SEM = lesson("SEM", {
    when: {
      rhythm: "I",
      dates: rooms.map((room, i) => ({
        day: `2026-10-0${i + 5}`,
        start: 480,
        end: 570,
        room,
        lecturer: "",
      })),
    },
  });
  const { lesson: read } = readForm({ ...formOf(SEM), note: "neu" }, SEM);
  expect(read).toEqual({ ...SEM, note: "neu" });
});
