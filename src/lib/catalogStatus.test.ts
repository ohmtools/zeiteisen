import { expect, test } from "vitest";
import { catalogStatus } from "@/lib/catalogStatus";
import { Catalog } from "@/lib/primitives/catalog";
import { fakeCatalog, subject, timetable } from "@/lib/primitives/fixtures.test-util";

const subjects = [subject("M1")];
const bei3 = timetable("BEI3", subjects, { origin: { kind: "catalog", path: "BEI3.json" } });
const without = fakeCatalog({ "timetables/WS27.json": subjects }).catalog;
const reached = { online: true, ignored: false, answer: "ok" as const };

test("a timetable its catalog no longer lists is not called current", () => {
  expect(catalogStatus(bei3, without, reached)).toBe("gone");
});

test("a listed timetable is current or outdated, also by the index kept from last time", () => {
  const same = fakeCatalog({ "timetables/BEI3.json": subjects }).catalog;
  const newer = fakeCatalog({ "timetables/BEI3.json": [subject("M2")] }).catalog;
  for (const answer of ["ok", "waiting", "failed"] as const) {
    expect(catalogStatus(bei3, same, { ...reached, answer })).toBe("current");
    expect(catalogStatus(bei3, newer, { ...reached, answer })).toBe("update");
  }
});

test("no timetable is called gone unless the catalog itself has just said so", () => {
  for (const catalog of [without, Catalog.empty]) {
    expect(catalogStatus(bei3, catalog, { ...reached, answer: "waiting" })).toBe("loading");
    expect(catalogStatus(bei3, catalog, { ...reached, answer: "failed" })).toBe("unreachable");
    expect(catalogStatus(bei3, catalog, { ...reached, online: false })).toBe("unreachable");
    expect(catalogStatus(bei3, catalog, { ...reached, ignored: true })).toBe("ignored");
  }
});

test("an own timetable has no catalog to be gone from", () => {
  expect(catalogStatus(timetable("Mine", subjects), without, reached)).toBe("own");
});
