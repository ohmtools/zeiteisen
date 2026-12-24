import { describe, expect, it } from "vitest";
import { type Kept, keptFollowed, keptPrefix } from "@/lib/kept";
import { profile, subject, timetable } from "@/lib/primitives/fixtures.test-util";
import type { Profile } from "@/lib/primitives/profile";
import { Subjects } from "@/lib/primitives/subject";

it("moves what is kept along when a profile, a timetable or both are renamed, here or in another tab, and nothing else", () => {
  const plan = (name: string, timetableName: string) =>
    profile(name, [timetable(timetableName, []), timetable("T2", [])]);
  const other = profile("PQ", [timetable("T", [])]);
  const kept = new Map<string, Kept>(
    [keptPrefix("P", "T"), keptPrefix("P", "T2"), keptPrefix("PQ", "T")].map((prefix) => [
      `${prefix}2.1`,
      [],
    ]),
  );
  const follow = (after: Profile[]) =>
    new Set(keptFollowed(kept, [plan("P", "T"), other], after).keys());
  expect(follow([plan("Q", "T"), other])).toEqual(
    new Set(["Q\nT\n2.1", "Q\nT2\n2.1", "PQ\nT\n2.1"]),
  );
  expect(follow([plan("P", "U"), other])).toEqual(
    new Set(["P\nU\n2.1", "P\nT2\n2.1", "PQ\nT\n2.1"]),
  );
  expect(follow([plan("Q", "U"), other])).toEqual(
    new Set(["Q\nU\n2.1", "Q\nT2\n2.1", "PQ\nT\n2.1"]),
  );
});

describe("what is kept stays with its switched-off group", () => {
  const g21 = { category: 2, index: 1 };
  const classes = [subject("A", { group: g21 }), subject("B", { group: g21 })];
  const off = timetable("T", classes, {
    subjects: Subjects.fromSubjects(classes, () => ({ enabled: false })),
  });
  const plan = profile("P", [off]);
  const kept = new Map<string, Kept>([["P\nT\n2.1", [{ index: 0, subject: classes[0] }]]]);

  it("and is forgotten once a class of it is switched on by itself", () => {
    const on = { ...off, subjects: off.subjects.with(1, { enabled: true }) };
    expect(keptFollowed(kept, [plan], [profile("P", [on])]).size).toBe(0);
  });

  it("not with a copy that takes over the name", () => {
    const copy = { ...plan, name: "P 2" };
    const duplicated = keptFollowed(kept, [plan], [plan, copy]);
    const alone = keptFollowed(duplicated, [plan, copy], [copy]);
    expect(keptFollowed(alone, [copy], [{ ...copy, name: "P" }]).size).toBe(0);
  });

  it("and comes back with the undo of removing its timetable or its profile", () => {
    const empty = profile("P", []);
    const without = keptFollowed(kept, [plan], [empty]);
    expect(without.size).toBe(0);
    expect(keptFollowed(without, [empty], [plan])).toEqual(kept);

    const fresh = profile("Fresh", []);
    const deleted = keptFollowed(kept, [plan], [fresh]);
    expect(deleted.size).toBe(0);
    expect(keptFollowed(deleted, [fresh], [plan])).toEqual(kept);
  });
});
