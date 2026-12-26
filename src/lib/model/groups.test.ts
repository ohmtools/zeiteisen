import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { misfitting, readGroup, writtenGroup } from "./groups";

describe("a group as text", () => {
  it.each(
    reference<string, { category: number; index: number; name: string } | null>(
      "model-groups-read",
    ).cases,
  )("$name", ({ given, expected }) => {
    const group = readGroup(given);
    expect(group && { ...group, name: writtenGroup(group) }).toEqual(
      expected ?? undefined,
    );
  });
});

describe("whether groups fit together", () => {
  it.each(
    reference<string[], { fits: boolean; first?: string }>("model-groups-fit")
      .cases,
  )("$name", ({ given, expected: { fits, first } }) => {
    const found = misfitting(given.map((text) => readGroup(text)!));
    expect(found && writtenGroup(found)).toBe(first);
    expect(found === undefined).toBe(fits);
  });
});
