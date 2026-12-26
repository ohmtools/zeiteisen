import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { jsonIn } from "./reading";

// The skill's `validate.py` judges by these files what a model has read from a PDF.

interface Schema {
  type?: string;
  [keyword: string]: unknown;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const TYPES: Record<string, (value: unknown) => boolean> = {
  array: Array.isArray,
  boolean: (value) => typeof value === "boolean",
  integer: Number.isInteger,
  number: (value) => typeof value === "number",
  object: isObject,
  string: (value) => typeof value === "string",
};

type Rule = (value: never, rule: never) => boolean;
/** A keyword says nothing of a value of another type. */
const RULES: Record<string, Rule> = {
  type: (value, type: string) => TYPES[type](value),
  const: (value, one) => value === one,
  enum: (value, all: unknown[]) => all.includes(value),
  oneOf: (value, all: Schema[]) =>
    all.filter((schema) => accepts(schema, value)).length === 1,
  properties: (value: unknown, all: Record<string, Schema>) =>
    !isObject(value) ||
    Object.entries(all).every(
      ([key, schema]) => !(key in value) || accepts(schema, value[key]),
    ),
  required: (value: unknown, keys: string[]) =>
    !isObject(value) || keys.every((key) => key in value),
  items: (value: unknown, schema: Schema) =>
    !Array.isArray(value) || value.every((one) => accepts(schema, one)),
  minItems: (value: unknown, least: number) =>
    !Array.isArray(value) || value.length >= least,
  minLength: (value: unknown, least: number) =>
    typeof value !== "string" || value.length >= least,
  pattern: (value: unknown, pattern: string) =>
    typeof value !== "string" || new RegExp(pattern, "u").test(value),
  minimum: (value: unknown, least: number) =>
    typeof value !== "number" || value >= least,
  exclusiveMinimum: (value: unknown, below: number) =>
    typeof value !== "number" || value > below,
  maximum: (value: unknown, most: number) =>
    typeof value !== "number" || value <= most,
  // They judge nothing: a date has a pattern, too.
  format: () => true,
  default: () => true,
  $schema: () => true,
};

const accepts = (schema: Schema, value: unknown): boolean =>
  Object.entries(schema).every(([keyword, rule]) =>
    RULES[keyword](value as never, rule as never),
  );

const textOf = (kind: string) =>
  readFileSync(`skill/zeiteisen-generator/${kind}/schema.json`, "utf8");

describe.each([
  {
    kind: "timetable",
    released:
      "6f67ef4dccf4ac82694c548f3488ae96ee3baa73a7dd22f0afbab9b27c8a8658",
    cannotSay: [
      "no name",
      "the end is the start",
      "the end before the start",
      "the end of a single date before its start",
      "group 2.3",
    ],
  },
  {
    kind: "dates",
    released:
      "35162d40ac49e7310adda57b1f5bc5c19dbb64ddd60c110579f1786b9c40b6e7",
    cannotSay: ["the lectures end before they begin"],
  },
  {
    kind: "locations",
    released:
      "c1c475730c996546c700025559a25b9aac69b8be378409e7913d66740f189ff1",
    cannotSay: [
      "no location",
      "no list of locations",
      "not an address",
      "an empty address",
      "without https",
      "another scheme",
      "a script",
      "one slash",
      "backslashes",
      "no host",
      "a port there is not",
      "a space in the host",
      "the name is said with its place",
    ],
  },
  {
    kind: "degree",
    released:
      "e149b5aa3086c3d9d843290db28e396f4c2d77f04e877f97fa13418a0c0e0662",
    cannotSay: [
      "no subject",
      "no list of subjects",
      "a number beyond all numbers",
    ],
  },
])("the skill's schema for $kind", ({ kind, released, cannotSay }) => {
  const schema = JSON.parse(textOf(kind)) as Schema;
  const { cases } = reference<{ text: string }, { refused?: unknown }>(
    `model-${kind}-files`,
  );
  const judged = cases.flatMap(({ name, given, expected }) => {
    const json = jsonIn(given.text);
    return json === undefined
      ? []
      : [
          {
            name,
            isTaken: !expected.refused,
            isAccepted: accepts(schema, json),
          },
        ];
  });

  it("accepts what the app takes", () =>
    expect(
      judged.filter(({ isTaken, isAccepted }) => isTaken && !isAccepted),
    ).toEqual([]));

  it("refuses what the app refuses, but for what a schema cannot say", () =>
    expect(
      judged
        .filter(({ isTaken, isAccepted }) => !isTaken && isAccepted)
        .map(({ name }) => name),
    ).toEqual(cannotSay));

  it("is as it was released", () =>
    expect(createHash("sha256").update(textOf(kind)).digest("hex")).toBe(
      released,
    ));
});
