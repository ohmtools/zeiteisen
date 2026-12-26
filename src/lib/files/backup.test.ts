import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import {
  type Backup,
  backupIn,
  rawBackup,
  readBackup,
  textsOf,
  writtenBackup,
} from "./backup";
import { backupFile } from "./saved";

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

describe("the backup of what the storage holds", () => {
  const textsIn = (texts: Record<string, string>) => (key: string) =>
    texts[key] ?? null;

  const backups = reference<Stored, string>("model-backup-written").cases.map(
    ({ name, given }) => ({
      name,
      backup: readBackup(JSON.stringify({ v: 1, ...given }))!,
    }),
  );

  it.each(backups)("holds what was restored: $name", ({ backup }) => {
    const textOf = textsIn(textsOf(backup));
    expect(backupIn(textOf)).toStrictEqual(backup);
    expect(rawBackup(textOf)).toBe(writtenBackup(backup));
  });

  it("can be restored when nothing is stored", () => {
    const nothing = backupIn(() => null);
    expect(nothing).toStrictEqual({
      profiles: [],
      active: null,
      dates: null,
      locations: null,
      degrees: [],
      sources: { dates: null, datesManual: false },
      catalogMode: "auto",
      catalogUrl: null,
      notes: "",
    });
    expect(rawBackup(() => null)).toBe(writtenBackup(nothing));
    expect(readBackup(rawBackup(() => null))).toStrictEqual(nothing);
  });

  it("leaves nothing out that the app cannot read", () => {
    const broken = [{ name: "Plan A", timetables: "?" }, { x: 1 }];
    const textOf = textsIn({
      "tt.profiles.v1": JSON.stringify(broken),
      "tt.active.v1": "null",
      "tt.dates.v1": '{"name": "WS',
      "tt.degrees.v1": "",
      "tt.notes.v1": '"Blatt 3"',
    });
    expect(backupIn(textOf)).toMatchObject({ profiles: [], dates: null });
    expect(JSON.parse(rawBackup(textOf))).toStrictEqual({
      v: 1,
      profiles: broken,
      active: null,
      dates: '{"name": "WS',
      locations: null,
      degrees: "",
      sources: { dates: null, datesManual: false },
      catalogMode: "auto",
      catalogUrl: null,
      notes: "Blatt 3",
    });
  });
});
