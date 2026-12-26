import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Both } from "~/lib/language";
import type { DegreeProgram } from "~/lib/model/degree-programs";
import { say } from "~/lib/model/saying.testing";
import {
  degreeProgramNameIn,
  degreeProgramNames,
  withLoaded,
} from "./degree-names";

describe("the names typed for degree programs", () => {
  it.each(
    reference<
      { typed: string[]; held: string[]; catalog: string[] },
      { name: string; problem?: Both; replaces?: string }[]
    >("model-degree-names").cases,
  )("$name", ({ given: { typed, held, catalog }, expected }) => {
    for (const language of ["de", "en"] as const)
      expect(
        degreeProgramNames(typed, { own: held, catalog }, say[language]),
      ).toStrictEqual(
        expected.map(({ problem, ...rest }) => ({
          ...rest,
          ...(problem && { problem: problem[language] }),
        })),
      );
  });
});

describe("the name proposed for a degree program", () => {
  it.each(reference<string, string>("model-degrees-file-name").cases)(
    "$name",
    ({ given, expected }) => expect(degreeProgramNameIn(given)).toBe(expected),
  );
});

describe("the user's own after some are loaded", () => {
  it.each(
    reference<{ held: string[]; added: string[] }, string[]>(
      "model-degrees-own",
    ).cases,
  )("$name", ({ given: { held, added }, expected }) => {
    const programOf = (name: string): DegreeProgram => ({ name, modules: [] });
    const old = held.map(programOf);
    const loaded = added.map(programOf);
    expect(
      withLoaded(old, loaded).map(
        (program) =>
          `${program.name}: ${old.includes(program) ? "old" : "new"}`,
      ),
    ).toEqual(expected);
  });
});
