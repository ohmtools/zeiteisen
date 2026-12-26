import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Language } from "~/lib/ohmtools/language";
import { lengthText, type ReadFile, readTextFile } from "./file";
import { sayingIn } from "./testing";

const { cases, length } = reference<{ base64: string; max: number }, ReadFile>(
  "notes-file",
);

describe("a text file for the notes", () => {
  it.each(cases)("$name", ({ given: { base64, max }, expected }) => {
    const bytes = Uint8Array.from(atob(base64), (sign) => sign.charCodeAt(0));
    expect(readTextFile(bytes, max)).toEqual(expected);
  });
});

describe("the length", () => {
  const said = length as Record<string, Record<Language, string> | null>;
  it.each(Object.entries(said))("%s", (count, expected) => {
    for (const language of ["de", "en"] as const)
      expect(
        lengthText(Number(count), sayingIn(language).notes, (count) =>
          count.toLocaleString(language),
        ),
      ).toBe(expected?.[language] ?? null);
  });
});
