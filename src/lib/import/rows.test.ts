import { expect, it } from "vitest";

import { indexOfTimetables } from "~/lib/catalog/testing";
import { findingIn } from "~/lib/links/importing";
import { hashOf } from "~/lib/model/hash";
import { lesson } from "~/lib/model/testing";
import { belongsTo, canImport, rowsOf } from "./rows";

const [here, offered, lost] = ["MA3", "PHY", "LOS"].map((name) => ({
  hash: hashOf([lesson(name)]),
}));
const find = findingIn(
  [],
  [{ name: "Meiner", lessons: [lesson("MA3")] }],
  indexOfTimetables({ "timetables/EI/BEI5.timetable": offered.hash }),
);
const none = new Set<number>();

it("says where each timetable is, and ticks what can be had", () => {
  const rows = rowsOf([here, offered, lost], {
    find,
    isSearching: false,
    left: none,
  });
  expect(
    rows.map(({ source, found, isTicked }) => [source, found?.name, isTicked]),
  ).toEqual([
    ["here", "Meiner", true],
    ["catalog", "BEI5", true],
    ["missing", undefined, false],
  ]);
  expect(canImport(rows)).toBe(true);
});

it("waits as long as the catalog may have what is missing", () => {
  const rows = rowsOf([here, lost], { find, isSearching: true, left: none });
  expect(rows.map(({ source }) => source)).toEqual(["here", "loading"]);
  expect(canImport(rows)).toBe(false);
  expect(
    canImport(rowsOf([here], { find, isSearching: true, left: none })),
  ).toBe(true);
});

it("needs one that is wanted", () => {
  const now = { find, isSearching: false };
  const both = [here, offered];
  expect(canImport(rowsOf(both, { ...now, left: new Set([0]) }))).toBe(true);
  expect(canImport(rowsOf(both, { ...now, left: new Set([0, 1]) }))).toBe(
    false,
  );
  expect(canImport(rowsOf([], { ...now, left: none }))).toBe(false);
  expect(canImport(rowsOf([lost], { ...now, left: none }))).toBe(false);
});

it("knows which files belong to the link", () => {
  expect(belongsTo([here, lost], [lesson("LOS")])).toBe(true);
  expect(belongsTo([here, lost], [lesson("PHY")])).toBe(false);
});
