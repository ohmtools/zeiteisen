import { expect, it } from "vitest";
import { m } from "@/i18n";
import { profile } from "@/lib/primitives/fixtures.test-util";
import { checkProfileName } from "@/lib/profileNames";
import { freeProfileName } from "@/lib/profileState";

const profiles = [profile("Plan A", [])];

it("takes a free name, trimmed", () => {
  expect(checkProfileName(" Plan B ", profiles)).toEqual({
    name: "Plan B",
    problem: null,
    valid: true,
  });
});

it("refuses one that is taken, whatever the case, or is no file name", () => {
  expect(checkProfileName("plan a", profiles)).toMatchObject({
    problem: m.profile_name_taken(),
    valid: false,
  });
  expect(checkProfileName("Plan.", profiles)).toMatchObject({
    problem: m.name_invalid_end(),
    valid: false,
  });
});

it("refuses an empty one without a word", () => {
  expect(checkProfileName("  ", profiles)).toEqual({ name: "", problem: null, valid: false });
});

it("proposes a name that is free", () => {
  const first = freeProfileName(profiles);
  expect(first).toBe(m.profile_default());
  expect(freeProfileName([profile(first, [])])).toBe(`${first} 2`);
});
