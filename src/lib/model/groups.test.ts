import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { readGroup, writtenGroup } from "./groups";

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
