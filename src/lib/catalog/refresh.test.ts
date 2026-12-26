import { expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Catalog, CatalogMode } from "~/lib/model/catalog";
import { CATALOG } from "~/lib/storage";
import { readIndex } from "./entries";
import { newsIn, refreshed, wantedFiles } from "./refresh";

interface Given {
  mode: CatalogMode;
  held: Catalog;
  index: unknown;
  answers: Record<string, unknown>;
  own: { locations: boolean; degrees: string[] };
}
interface Expected {
  asked: string[];
  held: Catalog;
  news: { locations: boolean; degrees: boolean };
}
const { cases } = reference<Given, Expected>("model-catalog-refresh");

it.each(cases)("$name", ({ given, expected }) => {
  const { mode, held, answers, own } = given;
  const index = readIndex(given.index)!;
  const asked = wantedFiles(held, index, mode);
  expect(asked.toSorted()).toEqual(expected.asked.toSorted());
  const came = new Map(
    Object.entries(answers).filter(([path]) => asked.includes(path)),
  );
  const after = refreshed(held, index, came, mode);
  expect(after).toEqual(expected.held);
  // Whatever is stored can be read again.
  expect(CATALOG.read(CATALOG.write(after))).toEqual(after);
  expect(
    newsIn(held, after, {
      hasLocations: own.locations,
      degreePrograms: own.degrees,
    }),
  ).toEqual({
    locations: expected.news.locations,
    degreePrograms: expected.news.degrees,
  });
});
