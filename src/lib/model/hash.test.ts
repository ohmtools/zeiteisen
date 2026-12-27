import { serialize } from "ohash";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { digest as ofBrowsers } from "../../../node_modules/ohash/dist/crypto/js/index.mjs";
import { digest as ofNode } from "../../../node_modules/ohash/dist/crypto/node/index.mjs";
import { reference } from "../../../test/reference";
import { hashOf, hashOfRaw, inOrder } from "./hash";
import { type Lesson, storedLesson } from "./lesson";
import { lesson, lessonsIn } from "./testing";

let digest = ofNode;
vi.mock("ohash", async (original) => ({
  ...(await original<typeof import("ohash")>()),
  digest: (text: string) => digest(text),
}));

// The catalog's script runs in Node, where `ohash` is another one than in browsers.
describe.each([
  ["Node", ofNode],
  ["browsers", ofBrowsers],
])("in %s", (_, one) => {
  beforeAll(() => void (digest = one));

  describe("the text of a value and its hash", () => {
    it.each(
      reference<unknown, { text: string; hash: string }>("model-hash-text")
        .cases,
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

  it("half an emoji counts as the sign that stands for what cannot be read", () => {
    const cut = lesson("Projekt \ud83d", { room: "\ude00\ud83d 😀" });
    expect(hashOf([cut])).toBe("f1Ed97Va");
    expect(hashOfRaw(["Plan \ud83d"])).toBe("WMtOZ0zK");
  });
});

/** As a store of Solid gives it: every object behind a proxy */
const proxied = <T>(value: T): T =>
  typeof value === "object" && value
    ? new Proxy(value, { get: (...read) => proxied(Reflect.get(...read)) })
    : value;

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
