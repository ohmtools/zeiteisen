import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { CatalogMode, Sources } from "~/lib/model/catalog";
import { hashOfRaw } from "~/lib/model/hash";
import { SOURCES } from "~/lib/storage";
import { areDatesNews, datesIn, wantedDates } from "./dates";
import { indexOf } from "./testing";

const sourcesIn = (stored: unknown): Sources =>
  SOURCES.read(JSON.stringify(stored));

it.each(
  reference<
    { sources: unknown; files: unknown[]; mode: CatalogMode },
    string | null
  >("model-catalog-dates").cases,
)("wanted: $name", ({ given: { sources, files, mode }, expected }) =>
  expect(
    wantedDates(sourcesIn(sources), indexOf(files), mode)?.path ?? null,
  ).toBe(expected),
);

it.each(
  reference<{ before: unknown; after: unknown; files: unknown[] }, boolean>(
    "model-catalog-dates-told",
  ).cases,
)("told: $name", ({ given: { before, after, files }, expected }) =>
  expect(
    areDatesNews(sourcesIn(before), sourcesIn(after), indexOf(files)),
  ).toBe(expected),
);

describe("the dates of the catalog", () => {
  const DATES = {
    year: 2026,
    lectureStart: "2026-10-05",
    lectureEnd: "2027-01-22",
  };
  const held = (data: unknown, listed = hashOfRaw(data)) => ({
    index: indexOf([{ path: "dates.json", kind: "dates", hash: listed }]),
    files: { "dates.json": { hash: hashOfRaw(data), data } },
  });

  it("are read from the copy", () =>
    expect(datesIn(held(DATES), "auto")).toEqual({
      semester: { ...DATES, events: [] },
      file: { path: "dates.json", kind: "dates", hash: hashOfRaw(DATES) },
    }));

  it("are the kept ones of a frozen catalog, noted as what they are", () =>
    expect(datesIn(held(DATES, "another0"), "freeze")).toMatchObject({
      semester: DATES,
      file: { hash: hashOfRaw(DATES) },
    }));

  it("are none that the index does not announce, that cannot be read or did not come", () => {
    expect(datesIn(held(DATES, "another0"), "auto")).toBeUndefined();
    expect(datesIn(held({ year: "x" }), "auto")).toBeUndefined();
    expect(datesIn({ ...held(DATES), files: {} }, "auto")).toBeUndefined();
    expect(datesIn({ index: null, files: {} }, "auto")).toBeUndefined();
  });
});
