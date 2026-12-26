import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { type Backup, readBackup, textsOf } from "./backup";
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
