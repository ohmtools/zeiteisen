import { describe, expect, it } from "vitest";

import { reference } from "../../test/reference";
import { differencesOf, linesOf, titleOf } from "./differences";
import type { Lesson } from "./model/lesson";
import { say as model } from "./model/saying.testing";
import { lessonsIn } from "./model/stored.testing";
import { say as time } from "./time/testing";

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
        de: linesOf(change, { model: model.de, time: time.de }),
        en: linesOf(change, { model: model.en, time: time.en }),
      })),
    }).toEqual(expected);
  });
});
