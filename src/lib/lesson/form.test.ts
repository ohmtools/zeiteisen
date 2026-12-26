import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Kind, Lesson } from "~/lib/model/lesson";
import { storedLesson } from "~/lib/model/lesson";
import { lessonIn, lessonsIn } from "~/lib/model/stored.testing";
import {
  checked,
  formOf,
  kindsInOrder,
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
