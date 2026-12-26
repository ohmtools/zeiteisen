import { describe, expect, it } from "vitest";

import { readGroup, writtenGroup } from "~/lib/model/groups";
import { reference } from "../../../test/reference";
import { misfitting } from "./fit";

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
