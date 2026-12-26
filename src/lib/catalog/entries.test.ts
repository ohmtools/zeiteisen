import { expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { parsed } from "~/lib/model/checks";
import { degreeProgramsIn, firstOf, offersIn, readIndex } from "./entries";

const { cases } = reference<string, object | null>("model-catalog-index");

it.each(cases)("an index: $name", ({ given, expected }) => {
  const index = readIndex(parsed(given));
  const read = index && {
    index,
    timetables: offersIn(index).map(({ name, origin, file }) => ({
      origin: origin.path,
      name,
      hash: file.hash,
    })),
    degreePrograms: degreeProgramsIn(index).map(({ name }) => name),
    dates: firstOf("dates", index)?.path ?? null,
    locations: firstOf("locations", index)?.path ?? null,
  };
  expect(read).toEqual(expected);
});

it("without an index there is nothing in it", () => {
  expect(readIndex(undefined)).toBeNull();
  expect(offersIn(null)).toEqual([]);
  expect(firstOf("dates", null)).toBeUndefined();
});
