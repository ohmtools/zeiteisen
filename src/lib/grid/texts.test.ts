import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Day } from "~/lib/days";
import { type Column, COLUMNS, type Kind } from "~/lib/model/lesson";
import { say, timetablesOf } from "~/lib/time/testing";
import { gridOf } from "./grid";
import { blocksOf } from "./lanes";
import {
  collectedNames,
  collectedText,
  colourOf,
  hiddenText,
  kindsText,
  linesUnderOther,
} from "./texts";

interface Said {
  column: Column;
  kinds: string;
  lines?: string[];
  hidden: string;
  hiddenWithNote: string;
}

describe("what a block says", () => {
  it.each(
    reference<
      { timetables: unknown; view: "week" | "general"; monday: Day },
      { de: Said; en: Said }
    >("time-block-texts").cases,
  )("$name", ({ given: { timetables, view, monday }, expected }) => {
    const { columns } = gridOf(
      timetablesOf(timetables),
      view === "week"
        ? { view, week: monday, semester: null }
        : { view, filter: "all" },
    );
    const [meeting] = COLUMNS.flatMap((column) => columns[column]);
    for (const language of ["de", "en"] as const)
      expect({
        column: meeting.column,
        kinds: kindsText(meeting.lesson),
        ...(meeting.column === "other" && {
          lines: linesUnderOther(meeting, say[language]),
        }),
        hidden: hiddenText(meeting, say[language], false),
        hiddenWithNote: hiddenText(meeting, say[language], true),
      }).toEqual(expected[language]);
  });
});

it.each(
  reference<{ classes: string[]; lines: number }, unknown>("time-collected")
    .cases,
)("$name", ({ given: { classes, lines }, expected }) =>
  expect(collectedNames(classes, lines)).toEqual(expected),
);

it.each(reference<{ kinds: Kind[] }, Kind>("time-colours").cases)(
  "the colour of $name",
  ({ given, expected }) => expect(colourOf(given.kinds)).toBe(expected),
);

it("reads out what a collected block holds", () => {
  const subject = (name: string, from: number, to: number) => ({
    repeat: {
      type: "A",
      day: "monday",
      startTime: { hour: from, minute: 0 },
      endTime: { hour: to, minute: 0 },
    },
    name,
    kind: ["SU"],
  });
  const { columns } = gridOf(
    timetablesOf([
      {
        name: "BEI3",
        origin: { kind: "local" },
        subjects: {
          subjects: [subject("PHY", 9, 11), subject("MA3", 8, 10)],
          extra: [{ enabled: true }, { enabled: true }],
        },
      },
    ]),
    { view: "general", filter: "all" },
  );
  const [block] = blocksOf(columns.monday, 48);
  expect(collectedText(block, say.de)).toBe(
    "Mehrere Termine, Mo, 08:00–11:00: MA3, PHY",
  );
  expect(collectedText(block, say.en)).toBe(
    "Several classes, Mon, 08:00–11:00: MA3, PHY",
  );
});
