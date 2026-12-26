import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { storedProfile } from "~/lib/model/profile";
import { profileIn } from "~/lib/model/stored.testing";
import { PROFILES } from "~/lib/storage";
import { type Backup, readBackup, textsOf } from "./backup";
import { readTimetable } from "./own-files";
import { readProfile } from "./profile";
import { backupFile, profileFile, timetableFile } from "./saved";

/** The state a reference value describes as it is stored */
type Stored = Record<string, unknown>;

/** What a state is as it is stored: the parts of `textsOf`, in the order of a backup */
const stored = (backup: Backup) => {
  const [profiles, active, dates, locations, degrees, ...others] =
    Object.values(textsOf(backup)).map((text): unknown => JSON.parse(text));
  const [sources, catalogMode, catalogUrl, notes] = others;
  return {
    profiles,
    active,
    dates,
    locations,
    degrees,
    sources,
    catalogMode,
    catalogUrl,
    notes,
  };
};

describe("a backup", () => {
  it.each(reference<string, Stored | null>("model-backup").cases)(
    "$name",
    ({ given, expected }) => {
      const backup = readBackup(given);
      expect(backup ? stored(backup) : null).toStrictEqual(expected);
    },
  );

  it.each(reference<Stored, string>("model-backup-written").cases)(
    "is written: $name",
    ({ given, expected }) => {
      const backup = readBackup(JSON.stringify({ v: 1, ...given }))!;
      const { name, text } = backupFile(backup, "2026-10-27");
      expect(name).toBe("zeiteisen-2026-10-27.backup");
      expect(JSON.parse(text)).toStrictEqual(JSON.parse(expected));
      expect(text).toBe(JSON.stringify(JSON.parse(text), null, 2));
      expect(Object.keys(JSON.parse(text))).toEqual(
        Object.keys(JSON.parse(expected)),
      );
      expect(readBackup(text)).toStrictEqual(backup);
    },
  );
});

describe("a profile's file", () => {
  it.each(
    reference<{ file: string; text: string; taken: string[] }, unknown>(
      "model-profile-files",
    ).cases,
  )("$name", ({ given: { file, text, taken }, expected }) => {
    const profile = readProfile(file, text, taken, "Neuer Stundenplan");
    expect(
      profile ? JSON.parse(PROFILES.write([profile]))[0] : null,
    ).toStrictEqual(expected);
  });

  it.each(
    reference<{ name: string }, string>("model-profile-files-written").cases,
  )("is written: $name", ({ given, expected }) => {
    const profile = profileIn(given);
    const { name, text } = profileFile(profile);
    expect(name).toBe(`${given.name}.profile`);
    expect(JSON.parse(text)).toStrictEqual(JSON.parse(expected));
    expect(text).toBe(JSON.stringify(JSON.parse(text), null, 2));
    expect(readProfile(name, text, [], "")).toStrictEqual({
      ...profile,
      isLocked: false,
      timetables: profile.timetables.map((timetable) => ({
        ...timetable,
        rejected: [],
      })),
    });
  });

  it("names a timetable of whose name nothing can be kept", () => {
    const text = JSON.stringify(
      ["...", ". ."].map((name) => ({
        name,
        origin: { kind: "local" },
        subjects: { subjects: [], extra: [] },
      })),
    );
    const profile = readProfile("P.profile", text, [], "New timetable")!;
    expect(storedProfile(profile).timetables.map(({ name }) => name)).toEqual([
      "New timetable",
      "New timetable 2",
    ]);
  });
});

it("a timetable's file holds its lessons and not what is on", () => {
  const cases = reference<{ text: string }, { classes?: unknown }>(
    "model-timetable-files",
  ).cases;
  const { given } = cases.find(({ name }) => name === "every field")!;
  const reading = readTimetable("a:b.timetable", given.text, "");
  if ("refusal" in reading) throw new Error("It was refused.");
  const { lessons } = reading.value;
  const file = timetableFile({
    name: "a:b",
    origin: { kind: "local" },
    rejected: ["abc"],
    entries: lessons.map((lesson) => ({ lesson, isOn: false })),
  });
  expect(file.name).toBe("a-b.timetable");
  expect(readTimetable(file.name, file.text, "")).toStrictEqual({
    value: { name: "a-b", lessons },
  });
  expect(file.text).not.toMatch(/enabled|abc/);
});
