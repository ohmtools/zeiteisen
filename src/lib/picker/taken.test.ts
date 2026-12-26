import { expect, it } from "vitest";

import type { CatalogFile } from "~/lib/model/catalog";
import { lesson } from "~/lib/model/testing";
import { emptyTimetable } from "~/lib/profiles/steps";
import type { Choice } from "./choices";
import { takenFrom } from "./taken";

const MA3 = lesson("MA3");

const ofCatalog = (path: string, name: string): Choice => ({
  kind: "catalog",
  id: path,
  name,
  hash: "1",
  folder: "EI",
  offer: {
    name,
    origin: { kind: "catalog", path },
    file: { path } as CatalogFile,
  },
});

it("what comes is on, with where it is from; what does not is named", async () => {
  const { timetables, failed } = await takenFrom(
    [
      ofCatalog("EI/BEI3.timetable", "BEI3"),
      ofCatalog("EI/BEI5.timetable", "BEI5"),
      { kind: "file", id: "a", name: "", hash: "2", lessons: [MA3] },
      { kind: "empty", id: "b", name: "Leer", hash: null },
    ],
    async ({ path }) => (path === "EI/BEI3.timetable" ? [MA3] : undefined),
    "Neu",
  );
  expect(timetables).toEqual([
    {
      ...emptyTimetable("BEI3"),
      origin: { kind: "catalog", path: "EI/BEI3.timetable" },
      entries: [{ lesson: MA3, isOn: true }],
    },
    { ...emptyTimetable("Neu"), entries: [{ lesson: MA3, isOn: true }] },
    emptyTimetable("Leer"),
  ]);
  expect(failed).toEqual(["EI/BEI5.timetable"]);
});

it("a copy keeps its choice, and nothing of what is remembered; a name of old times is repaired", async () => {
  const timetable = {
    ...emptyTimetable("a:b"),
    entries: [{ lesson: MA3, isOn: false, isRemembered: true }],
  };
  const { timetables } = await takenFrom(
    [
      {
        kind: "profile",
        id: "a",
        name: "a:b",
        hash: "1",
        profile: "Plan B",
        timetable,
      },
    ],
    async () => undefined,
    "Neu",
  );
  expect(timetables).toEqual([
    { ...emptyTimetable("a-b"), entries: [{ lesson: MA3, isOn: false }] },
  ]);
});
