import { describe, expect, it } from "vitest";

import { reference } from "../../test/reference";
import { differencesOf, linesOf, titleOf } from "./differences";
import type { Lesson } from "./model/lesson";
import { sayModel, sayTime } from "./testing";
import { lesson, lessonsIn } from "./model/testing";

interface Expected {
  same: number;
  added: number[];
  removed: number[];
  changed: {
    before: number;
    after: number;
    title: string;
    de: string[];
    en: string[];
  }[];
}

const { cases } = reference<Record<"before" | "after", unknown[]>, Expected>(
  "model-differences",
);

/** Of equal lessons the first place stands for all. */
const placeIn = (lessons: Lesson[]) => {
  const contents = lessons.map((lesson) => JSON.stringify(lesson));
  return (lesson: Lesson) => contents.indexOf(JSON.stringify(lesson));
};

describe("differencesOf", () => {
  it.each(cases)("$name", ({ given, expected }) => {
    const before = lessonsIn(given.before);
    const after = lessonsIn(given.after);
    const { same, added, changed, removed } = differencesOf(before, after);
    expect({
      same,
      added: added.map(placeIn(after)),
      removed: removed.map(placeIn(before)),
      changed: changed.map((change) => ({
        before: placeIn(before)(change.before),
        after: placeIn(after)(change.after),
        title: titleOf(change.after),
        de: linesOf(change, { model: sayModel.de, time: sayTime.de }),
        en: linesOf(change, { model: sayModel.en, time: sayTime.en }),
      })),
    }).toEqual(expected);
  });
});

describe("umlauts that the new version stores in two parts", () => {
  const say = { model: sayModel.de, time: sayTime.de };
  const texts = {
    room: "Hörsaal",
    lecturer: "Müller",
    note: "für alle",
    degreeProgram: "B-ÜT",
  };
  const inTwo = Object.fromEntries(
    Object.entries(texts).map(([key, text]) => [key, text.normalize("NFD")]),
  );
  const before = lesson("Übung", texts);
  const name = "Übung".normalize("NFD");

  it("are no change", () =>
    expect(differencesOf([before], [lesson(name, inTwo)])).toEqual({
      same: 1,
      added: [],
      changed: [],
      removed: [],
    }));

  it("are not named beside a real one", () => {
    const after = lesson(name, { ...inTwo, times: "10:00-11:30" });
    const { added, changed, removed } = differencesOf([before], [after]);
    expect([added, removed]).toEqual([[], []]);
    expect(changed.flatMap((change) => linesOf(change, say))).toHaveLength(1);
  });

  it("are not named as other dates", () => {
    const days = ["2026-10-24"];
    const [old, now] = [
      lesson("Übung", { ...texts, days }),
      lesson(name, { ...inTwo, days, isOnDemand: true }),
    ];
    expect(linesOf({ before: old, after: now }, say)).toHaveLength(1);
  });
});
