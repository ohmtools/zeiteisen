import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { lesson, timetable, timetablesIn } from "~/lib/model/testing";
import { sayGroups } from "~/lib/testing";
import { warningsOf } from "./warnings";

describe("what the panel warns of", () => {
  it.each(
    reference<{ timetable: unknown }, { de: string[]; en: string[] }>(
      "groups-warnings",
    ).cases,
  )("$name", ({ given, expected }) => {
    const [timetable] = timetablesIn([given.timetable]);
    expect({
      de: warningsOf(timetable, sayGroups.de, "de"),
      en: warningsOf(timetable, sayGroups.en, "en"),
    }).toEqual(expected);
  });
});

it("a group that several subjects have in common is named once", () => {
  const plan = timetable("T", [
    lesson("A", { group: "2.1" }),
    lesson("A", { group: "3.1" }),
    lesson("B", { group: "3.1" }),
    lesson("B", { group: "3.2" }),
  ]);
  const [line] = warningsOf(plan, sayGroups.de, "de");
  expect(line.match(/\d\.\d/g)?.toSorted()).toEqual(["2.1", "3.1", "3.2"]);
});
