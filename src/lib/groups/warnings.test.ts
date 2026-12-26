import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { timetablesIn } from "~/lib/model/testing";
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
