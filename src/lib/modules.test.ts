import { expect, it } from "vitest";

import { reference } from "../../test/reference";
import type { Catalog } from "./model/catalog";
import { degreePrograms, moduleOf, spelledAsIn } from "./modules";
import { DEGREES } from "./storage";

const { cases } = reference<Record<string, unknown>, unknown>("model-modules");
const [programs, ...lessons] = cases;
const { held, own } = programs.given as {
  held: Catalog;
  own: { degrees: unknown };
};
const known = degreePrograms(held, DEGREES.read(JSON.stringify(own.degrees)));

it(programs.name, () =>
  expect(known.map(({ name }) => name).sort()).toEqual(programs.expected),
);

it.each(lessons)("$name", ({ given, expected }) => {
  const lesson = {
    name: given.class as string,
    degreeProgram: (given.degreeProgram as string | null) ?? undefined,
  };
  expect(moduleOf(lesson, known)?.name.de ?? null).toBe(expected);
});

it.each(
  reference<{ own: string[]; catalog: string[] }, string[]>(
    "model-degrees-spelling",
  ).cases,
)("the user's own: $name", ({ given: { own, catalog }, expected }) => {
  expect(spelledAsIn(catalog, own)).toEqual(expected);
});
