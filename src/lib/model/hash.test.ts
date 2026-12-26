import { serialize } from "ohash";
import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { hashOf, hashOfRaw, inOrder } from "./hash";
import { type Lesson, storedLesson } from "./lesson";
import { lessonsIn } from "./stored.testing";

describe("the text of a value and its hash", () => {
  it.each(
    reference<unknown, { text: string; hash: string }>("model-hash-text").cases,
  )("$name", ({ given, expected: { text, hash } }) => {
    expect(serialize(given)).toBe(text);
    expect(hashOfRaw(given)).toBe(hash);
  });
});

describe("the order and the hash of lessons", () => {
  it.each(
    reference<unknown[], { hash: string; order: number[]; text: string }>(
      "model-content-hash",
    ).cases,
  )("$name", ({ given, expected: { hash, order, text } }) => {
    const lessons = lessonsIn(given);
    expect(hashOf(lessons)).toBe(hash);
    const entries = lessons.map((lesson) => ({ lesson, isOn: true }));
    const ordered = inOrder(entries);
    expect(ordered.map((entry) => entries.indexOf(entry))).toEqual(order);
    const stored = ordered.map(({ lesson }) => storedLesson(lesson));
    expect(serialize(JSON.parse(JSON.stringify(stored)))).toBe(text);
  });
});

/** As a store of Solid gives it: every object behind a proxy */
const proxied = <T extends object>(value: T): T =>
  new Proxy(value, {
    get: (target, key) => {
      const found = Reflect.get(target, key);
      return typeof found === "object" ? proxied(found) : found;
    },
  });

it("the hash is the same for fields in another order, left out as undefined, and for a store", () => {
  const lessons = lessonsIn([
    {
      repeat: {
        type: "I",
        dates: [
          {
            date: "2026-10-24",
            startTime: { hour: 8, minute: 0 },
            endTime: { hour: 9, minute: 30 },
          },
        ],
      },
      name: "A",
      kind: ["SU"],
      group: { category: 2, index: 1 },
    },
  ]);
  const [lesson] = lessons;
  const turned = Object.fromEntries(
    Object.entries({ ...lesson, note: undefined }).toReversed(),
  ) as unknown as Lesson;
  expect(hashOf([turned])).toBe(hashOf(lessons));
  expect(hashOf(proxied(lessons))).toBe(hashOf(lessons));
});
