import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Kind, Lesson } from "~/lib/model/lesson";
import { lesson, timetablesIn } from "~/lib/model/testing";
import { suggested } from "./suggested";
import {
  endAfter,
  lessonsIn,
  type Offered,
  offersFor,
  otherCodes,
  usualTimes,
  writtenTimes,
} from "./suggestions";

it("an umlaut in two parts is the same, as some files hold it", () => {
  const name = "Übung".normalize("NFD");
  expect(suggested([{ value: name }], "übung")).toEqual([{ value: name }]);
  expect(otherCodes(["Übung"], [name], "de")).toEqual([]);
});

it("a code that a degree file holds twice is offered once", () => {
  expect(otherCodes(["MA3", "PHY", "MA3"], [], "de")).toEqual(["MA3", "PHY"]);
});

it("what a subject itself uses comes first, however its umlauts are stored", () => {
  const name = "Übung";
  const lessons = [
    lesson("MA3", { room: "KA.101" }),
    lesson("MA3", { room: "KA.101" }),
    lesson(name.normalize("NFD"), { room: "WE.001" }),
  ];
  expect(offersFor("room", lessons, { name, kinds: [] }, "de")).toEqual([
    "WE.001",
    "KA.101",
  ]);
});

it("a text is suggested once, as it first came, however its umlauts are stored", () => {
  const lessons = ["NFC", "NFD"].map((form) =>
    lesson("Übung".normalize(form), { room: "Hörsaal".normalize(form) }),
  );
  const offered = (field: Offered, lessons: Lesson[]) =>
    offersFor(field, lessons, { name: "", kinds: [] }, "de");
  expect(offered("name", lessons)).toEqual(["Übung"]);
  expect(offered("room", lessons)).toEqual(["Hörsaal"]);
  expect(offered("name", lessons.toReversed())).toEqual([
    "Übung".normalize("NFD"),
  ]);
});

describe("what the fields suggest", () => {
  const { cases } = reference<
    { timetables: unknown; name: string; kinds: Kind[]; codes: string[] },
    Record<"names" | "groups" | "lecturers" | "rooms" | "times", string[]>
  >("classes-suggestions");
  it.each(cases)("$name", ({ given, expected }) => {
    const lessons = lessonsIn(timetablesIn(given.timetables));
    const names = offersFor("name", lessons, given, "de");
    expect({
      names: [...names, ...otherCodes(given.codes, names, "de")],
      groups: offersFor("group", lessons, given, "de"),
      lecturers: offersFor("lecturer", lessons, given, "de"),
      rooms: offersFor("room", lessons, given, "de"),
      times: usualTimes(lessons).map(writtenTimes),
    }).toEqual(expected);
  });
});

it("a text with a file's stray space is no second offer, and its subject is known", () => {
  const lessons = [
    lesson("PHY", { lecturer: "Prof. A" }),
    lesson("PHY", { lecturer: "Prof. A" }),
    lesson("PHY", { lecturer: "Prof. A " }),
    lesson("MA3 ", { lecturer: "Prof. B" }),
  ];
  const offers = offersFor(
    "lecturer",
    lessons,
    { name: "MA3", kinds: [] },
    "de",
  );
  expect(offers).toEqual(["Prof. B", "Prof. A"]);
});

describe("which of them are shown", () => {
  const { cases } = reference<
    { value: string; hint: string | null; query: string },
    boolean
  >("classes-found");
  it.each(cases)("$name", ({ given, expected }) => {
    const all = [{ value: given.value, hint: given.hint ?? undefined }];
    expect(suggested(all, given.query)).toHaveLength(expected ? 1 : 0);
  });

  it("are fifty at most", () => {
    const all = Array.from({ length: 60 }, (_, i) => ({ value: `A${i}` }));
    expect(suggested(all, "a")).toEqual(all.slice(0, 50));
  });
});

describe("the end that follows the start", () => {
  const { cases } = reference<
    {
      usual: string[];
      before: { start: string; end: string };
      start: string;
    },
    { end: string }
  >("classes-end");
  it.each(cases)("$name", ({ given: { usual, before, start }, expected }) => {
    const times = usual.map((text) => {
      const [start, end] = text.split("-");
      return { start, end };
    });
    expect(endAfter(start, before, times) ?? before.end).toBe(expected.end);
  });
});
