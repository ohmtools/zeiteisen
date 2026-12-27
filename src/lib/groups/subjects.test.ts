import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { writtenGroup } from "~/lib/model/groups";
import type { Lesson } from "~/lib/model/lesson";
import { lesson, timetable, timetablesIn } from "~/lib/model/testing";
import { sayGroups, sayTime } from "~/lib/testing";
import { groupKey } from "./keys";
import {
  found,
  groupsOn,
  isUsed,
  kindsOf,
  lineOf,
  listed,
  problemOf,
} from "./subjects";
import { type Cell, treeOf } from "./tree";

interface Given {
  timetable: unknown;
  category: number | null;
  search: string;
}
interface Listed {
  name: string;
  kinds: string;
  used: string[];
  others: string[];
  hint: string | null;
  lines: Record<string, string>;
}

const names = (cells: Cell[]) =>
  cells.flatMap(({ group }) => (group ? [writtenGroup(group)] : []));

function listedIn(
  { timetable, category, search }: Given,
  language: "de" | "en",
): Listed[] {
  const [{ entries }] = timetablesIn([timetable]);
  const shown = treeOf(entries).find(({ size }) => size === category)!;
  return found(listed(shown, entries), search).map((subject) => {
    const problem = problemOf(subject);
    return {
      name: subject.name,
      kinds: kindsOf(subject),
      used: names(subject.shown.filter(isUsed)),
      others: names(subject.shown.filter((cell) => !isUsed(cell))),
      hint: problem ? sayGroups[language](problem) : null,
      lines: Object.fromEntries(
        subject.shown
          .flatMap(({ places }) => places)
          .map((place) => [
            place,
            lineOf(entries[place].lesson, sayTime[language]),
          ]),
      ),
    };
  });
}

describe("the subjects of a category", () => {
  it.each(
    reference<Given, { de: Listed[]; en: Listed[] }>("groups-subjects").cases,
  )("$name", ({ given, expected }) => {
    expect({ de: listedIn(given, "de"), en: listedIn(given, "en") }).toEqual(
      expected,
    );
  });
});

describe("a subject with groups in two categories", () => {
  /** What the view of a category says of it, and of which groups that are on */
  function saidOf(on: string[], size: number | null) {
    const { entries } = timetable(
      "T",
      ["", "2.1", "3.1"].map((group) => lesson("X", { group })),
    );
    for (const entry of entries)
      entry.isOn = on.includes(groupKey(entry.lesson));
    const category = treeOf(entries).find((one) => one.size === size)!;
    const [subject] = listed(category, entries);
    return [problemOf(subject), groupsOn(subject).map(writtenGroup).join(" ")];
  }

  it.each([
    [["2.1", "3.1"], "severalGroupsPicked", "2.1 3.1"],
    [["", "3.1"], undefined, "3.1"],
    [[""], undefined, ""],
    [[], "everyClassOff", ""],
  ])("with %j on it is judged alike in each of them", (on, problem, groups) => {
    for (const size of [2, 3])
      expect(saidOf(on, size)).toEqual([problem, groups]);
  });
});

it("the search finds a name with its umlauts in one part or in two", () => {
  const [composed, parted] = ["NFC", "NFD"].map((form) =>
    "Übertragung".normalize(form),
  );
  for (const [name, search] of [
    [parted, composed],
    [composed, parted],
  ]) {
    const { entries } = timetable("T", [lesson(name)]);
    expect(found(listed(treeOf(entries)[0], entries), search)).toHaveLength(1);
  }
});

it("classes whose name is stored in one part and in two are one subject", () => {
  const { entries } = timetable(
    "T",
    ["NFC", "NFD"].map((form) => lesson("Übertragung".normalize(form))),
  );
  expect(listed(treeOf(entries)[0], entries)).toHaveLength(1);
});

it("of two dates that begin together the line names the room of the one that ends first, as the details do", () => {
  const room = (end: string, room: string) => {
    const { when } = lesson("X", {
      days: ["2026-10-24"],
      times: `08:00-${end}`,
      room,
    });
    return when.rhythm === "I" ? when.dates : [];
  };
  const [long, short] = [room("10:00", "WE.001"), room("09:30", "KA.5")];
  const lines = [
    [...long, ...short],
    [...short, ...long],
  ].map((dates) =>
    lineOf(lesson("X", { when: { rhythm: "I", dates } }), sayTime.de),
  );
  expect(lines).toEqual([
    "2 Termine ab Sa., 24.10. 08:00 · KA.5",
    "2 Termine ab Sa., 24.10. 08:00 · KA.5",
  ]);
});

it("two classes that differ only in their end or in later dates read differently, with no more than it takes", () => {
  const dated = (...dates: [string, string][]) =>
    lesson("X", {
      when: {
        rhythm: "I",
        dates: dates.flatMap(([day, times]) => {
          const { when } = lesson("X", { days: [day], times });
          return when.rhythm === "I" ? when.dates : [];
        }),
      },
    });
  const linesOf = (...lessons: Lesson[]) =>
    lessons.map((one) => lineOf(one, sayTime.de, lessons));
  const weekly = ["08:00-09:30", "08:00-11:15", "10:00-11:30"].map((times) =>
    lesson("X", { column: "monday", times, room: "KA.1" }),
  );
  expect(linesOf(...weekly, weekly[2])).toEqual([
    "Mo 08:00–09:30 · KA.1",
    "Mo 08:00–11:15 · KA.1",
    "Mo 10:00 · KA.1",
    "Mo 10:00 · KA.1",
  ]);
  const first: [string, string] = ["2026-10-24", "08:00-09:30"];
  const [one, other] = linesOf(
    dated(first, ["2026-10-31", "08:00-09:30"]),
    dated(first, ["2026-11-07", "10:00-11:30"]),
  );
  expect(one).toMatch(
    /^2 Termine ab Sa\., 24\.10\. 08:00–09:30 · 31\.10\. 08:00–09:30/,
  );
  expect(other).toMatch(
    /^2 Termine ab Sa\., 24\.10\. 08:00–09:30 · 7\.11\. 10:00–11:30/,
  );
});

it("two classes that differ only in the room of a later date read differently", () => {
  const inRooms = (...rooms: string[]) =>
    lesson("X", {
      when: {
        rhythm: "I",
        dates: rooms.flatMap((room, i) => {
          const days = [`2026-10-${10 + 7 * i}`];
          const { when } = lesson("X", { days, times: "08:00-09:30", room });
          return when.rhythm === "I" ? when.dates : [];
        }),
      },
    });
  const lessons = [inRooms("KA.1", "KA.1"), inRooms("KA.1", "WE.2")];
  const lines = lessons.map((one) => lineOf(one, sayTime.de, lessons));
  expect(new Set(lines).size, lines.join("\n")).toBe(2);
});
