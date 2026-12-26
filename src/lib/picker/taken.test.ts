import { expect, it } from "vitest";

import type { CatalogFile } from "~/lib/model/catalog";
import { lessonIn } from "~/lib/model/stored.testing";
import { emptyTimetable } from "~/lib/profiles/steps";
import type { Choice } from "./choices";
import { takenFrom } from "./taken";

const lesson = lessonIn({
  repeat: {
    type: "A",
    day: "monday",
    startTime: { hour: 8, minute: 0 },
    endTime: { hour: 9, minute: 30 },
  },
  name: "MA3",
  kind: ["Ue"],
});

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
      { kind: "file", id: "a", name: "", hash: "2", lessons: [lesson] },
      { kind: "empty", id: "b", name: "Leer", hash: null },
    ],
    async ({ path }) => (path === "EI/BEI3.timetable" ? [lesson] : undefined),
    "Neu",
  );
  expect(timetables).toEqual([
    {
      ...emptyTimetable("BEI3"),
      origin: { kind: "catalog", path: "EI/BEI3.timetable" },
      entries: [{ lesson, isOn: true }],
    },
    { ...emptyTimetable("Neu"), entries: [{ lesson, isOn: true }] },
    emptyTimetable("Leer"),
  ]);
  expect(failed).toEqual(["EI/BEI5.timetable"]);
});

it("a copy keeps its choice, and nothing of what is remembered", async () => {
  const timetable = {
    ...emptyTimetable("A"),
    entries: [{ lesson, isOn: false, isRemembered: true }],
  };
  const { timetables } = await takenFrom(
    [
      {
        kind: "profile",
        id: "a",
        name: "A",
        hash: "1",
        profile: "Plan B",
        timetable,
      },
    ],
    async () => undefined,
    "Neu",
  );
  expect(timetables).toEqual([
    { ...emptyTimetable("A"), entries: [{ lesson, isOn: false }] },
  ]);
});
