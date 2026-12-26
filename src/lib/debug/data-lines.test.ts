import { expect, it } from "vitest";

import { backupIn } from "~/lib/files/backup";
import { ACTIVE, NOTES, PROFILES } from "~/lib/storage";
import { dataLines } from "./data-lines";

const subject = (name: string) => ({
  repeat: {
    type: "A",
    day: "monday",
    professor: "",
    location: "",
    startTime: { hour: 8, minute: 0 },
    endTime: { hour: 9, minute: 30 },
  },
  name,
  kind: ["SU"],
  onDemand: false,
  note: "Mein Hinweis",
});
const HELD: Record<string, string> = {
  [PROFILES.key]: JSON.stringify([
    { name: "Vorher" },
    {
      name: "Mein Plan",
      locked: true,
      timetables: [
        {
          name: "Mein Stundenplan",
          origin: { kind: "local" },
          subjects: {
            subjects: [subject("Geheimfach"), subject("Nebenfach")],
            extra: [{ enabled: true }, { enabled: false }],
          },
        },
      ],
    },
  ]),
  [ACTIVE.key]: '"Mein Plan"',
  [NOTES.key]: '"Meine Notizen"',
};
const NO_CATALOG = { index: null, files: {} };

it("counts, and names nothing of the user's", () => {
  const backup = backupIn((key) => HELD[key] ?? null);
  const catalog = {
    index: { version: 1 as const, generated: "2026-10-05", files: [] },
    files: { "dates.json": { hash: "a", data: {} } },
  };
  const lines = dataLines(backup, catalog, "https://catalog.example.org/");
  expect(lines).toEqual([
    "profiles: 2",
    "active profile: 1 timetables, 2 subjects, 1 enabled, locked",
    "catalog: auto, https://catalog.example.org/",
    "catalog on this device: 0 files listed, generated 2026-10-05, 1 files kept",
  ]);
  expect(lines.join()).not.toMatch(/Mein|fach|Vorher/);
});

it("says as much of a device that holds nothing", () => {
  const backup = backupIn(() => null);
  expect(dataLines(backup, NO_CATALOG, null)).toEqual([
    "profiles: 0",
    "active profile: 0 timetables, 0 subjects, 0 enabled",
    "catalog: auto, built-in URL",
    "catalog on this device: no index, 0 files kept",
  ]);
});
