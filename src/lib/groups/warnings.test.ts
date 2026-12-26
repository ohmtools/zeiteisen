import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { profileIn } from "~/lib/model/stored.testing";
import { say } from "./saying.testing";
import { warningsOf } from "./warnings";

describe("what the panel warns of", () => {
  it.each(
    reference<{ timetable: unknown }, { de: string[]; en: string[] }>(
      "groups-warnings",
    ).cases,
  )("$name", ({ given, expected }) => {
    const [timetable] = profileIn({
      name: "P",
      timetables: [given.timetable],
    }).timetables;
    expect({
      de: warningsOf(timetable, say.de, "de"),
      en: warningsOf(timetable, say.en, "en"),
    }).toEqual(expected);
  });
});
