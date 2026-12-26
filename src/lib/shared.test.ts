import { expect, test } from "vitest";

import { shared } from "./shared";

const copy = <T>(value: T): T => structuredClone(value);
const list = [{ name: "a" }, { name: "b", parts: [1, 2] }, { name: "c" }];

test("equal values stay the very same", () => {
  expect(shared(list, copy(list))).toBe(list);
  expect(shared("a", "b")).toBe("b");
  expect(shared(null, list)).toBe(list);
  expect(shared<object>([], {})).toEqual({});
});

test("only what changed is new", () => {
  const next = copy(list);
  next[1].name = "x";
  const result = shared(list, next);
  expect(result).toEqual(next);
  expect(result[0]).toBe(list[0]);
  expect(result[1]).not.toBe(list[1]);
  expect(result[1].parts).toBe(list[1].parts);
});

test("in a list that got longer or shorter the rest stays the same", () => {
  const longer = shared(list, [
    copy(list[0]),
    { name: "n" },
    ...copy(list.slice(1)),
  ]);
  expect(longer[0]).toBe(list[0]);
  expect(longer.slice(2)).toEqual(list.slice(1));
  expect(longer[2]).toBe(list[1]);
  expect(longer[3]).toBe(list[2]);
  const shorter = shared(list, copy(list.slice(1)));
  expect(shorter[0]).toBe(list[1]);
  expect(shorter[1]).toBe(list[2]);
});

test("a missing key is a change", () => {
  const before: { a?: number; b?: number } = { a: 1, b: undefined };
  expect("b" in shared(before, { a: 1 })).toBe(false);
});
