import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Day } from "~/lib/days";
import { type Column, COLUMNS, type Kind } from "~/lib/model/lesson";
import { timetablesIn } from "~/lib/model/testing";
import { sayTime } from "~/lib/testing";
import { gridOf } from "./grid";
import { kindsText } from "./kinds";
import { blocksOf } from "./lanes";
import {
  collectedNames,
  collectedText,
  colourOf,
  hiddenText,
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
      timetablesIn(timetables),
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
          lines: linesUnderOther(meeting, sayTime[language]),
        }),
        hidden: hiddenText(meeting, sayTime[language], false),
        hiddenWithNote: hiddenText(meeting, sayTime[language], true),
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

describe("what is read out of a collected block", () => {
  type Time = [hour: number, minute: number];
  const collected = (...classes: [string, Time, Time][]) => {
    const timeOf = ([hour, minute]: Time) => ({ hour, minute });
    const { columns } = gridOf(
      timetablesIn([
        {
          name: "BEI3",
          origin: { kind: "local" },
          subjects: {
            subjects: classes.map(([name, from, to]) => ({
              repeat: {
                type: "A",
                day: "monday",
                startTime: timeOf(from),
                endTime: timeOf(to),
              },
              name,
              kind: ["SU"],
            })),
            extra: classes.map(() => ({ enabled: true })),
          },
        },
      ]),
      { view: "general", filter: "all" },
    );
    const [block, ...others] = blocksOf(columns.monday, 48);
    expect(others).toEqual([]);
    return block;
  };

  it("its times and names", () => {
    const block = collected(["PHY", [9, 0], [11, 0]], ["MA3", [8, 0], [10, 0]]);
    expect(collectedText(block, sayTime.de)).toBe(
      "Mehrere Termine, Mo, 08:00–11:00: MA3, PHY",
    );
    expect(collectedText(block, sayTime.en)).toBe(
      "Several classes, Mon, 08:00–11:00: MA3, PHY",
    );
  });

  it("of short classes the time at which they end, not where their block does", () => {
    expect(
      collectedText(
        collected(["A", [18, 55], [19, 0]], ["B", [18, 55], [18, 58]]),
        sayTime.de,
      ),
    ).toBe("Mehrere Termine, Mo, 18:55–19:00: A, B");
  });
});
