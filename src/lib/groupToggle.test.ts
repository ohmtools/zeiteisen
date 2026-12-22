import { expect, it } from "vitest";
import { profile, subject, timetable } from "@/lib/primitives/fixtures.test-util";
import type { Profile } from "@/lib/primitives/profile";
import { Subjects } from "@/lib/primitives/subject";
import { categoriesOf } from "@/lib/primitives/tree";
import {
  type Kept,
  keptFollowed,
  keptPrefix,
  keptRenamed,
  toggleCategory,
  toggleGroup,
  type Toggle,
} from "@/lib/groupToggle";

const g21 = { category: 2, index: 1 };
const g22 = { category: 2, index: 2 };
const base = Subjects.fromSubjects(
  [
    subject("A", { group: g21 }),
    subject("B", { group: g21 }),
    subject("C", { group: g21 }),
    subject("D", { group: g22 }),
  ],
  () => ({ enabled: true }),
);
const [category] = categoriesOf(base);
const [g1] = category.groups;

const withEnabled = (subjects: typeof base, indexes: number[], enabled: boolean) =>
  indexes.reduce((all, i) => all.with(i, { enabled }), subjects);
const apply = (subjects: typeof base, toggle: Toggle) =>
  withEnabled(subjects, toggle.indexes, toggle.enabled);
const enabled = (subjects: typeof base) =>
  subjects.toExtra().flatMap((extra, i) => (extra.enabled ? [i] : []));

it("switches a partial group off and brings its pick back", () => {
  const partial = withEnabled(base, [1], false);
  const off = toggleGroup(partial, g1, undefined);
  const afterOff = apply(partial, off);
  expect(enabled(afterOff)).toEqual([3]);
  const kept = off.kept.get("2.1") ?? undefined;
  expect(kept?.map((one) => one.index)).toEqual([0, 2]);

  const on = toggleGroup(afterOff, g1, kept);
  expect(enabled(apply(afterOff, on))).toEqual([0, 2, 3]);
  expect(on.kept.get("2.1")).toBeNull();
});

it("switches a full group off and on as a whole", () => {
  const off = toggleGroup(base, g1, undefined);
  expect(off.kept.get("2.1")).toBeNull();
  const afterOff = apply(base, off);
  expect(enabled(apply(afterOff, toggleGroup(afterOff, g1, undefined)))).toEqual([0, 1, 2, 3]);
});

it("drops a kept class whose subject moved, and picks all when none is left", () => {
  const kept = [{ index: 0, subject: subject("X", { group: { category: 2, index: 1 } }) }];
  const off = withEnabled(base, [0, 1, 2], false);
  expect(toggleGroup(off, g1, kept).indexes).toEqual([0, 1, 2]);
});

it("toggles a whole category like a tri-state checkbox, keeping partial picks", () => {
  const partial = withEnabled(base, [1], false);
  const off = toggleCategory(partial, category, new Map());
  const afterOff = apply(partial, off);
  expect(enabled(afterOff)).toEqual([]);

  const kept = new Map([["2.1", off.kept.get("2.1")!]]);
  const afterOn = apply(afterOff, toggleCategory(afterOff, category, kept));
  expect(enabled(afterOn)).toEqual([0, 2, 3]);
});

it("switches the groups that are off on with some on, leaving a partial one as it is", () => {
  const some = withEnabled(base, [1, 3], false);
  expect(enabled(apply(some, toggleCategory(some, category, new Map())))).toEqual([0, 2, 3]);
});

it("moves what is kept along when a profile, a timetable or both are renamed, here or in another tab", () => {
  const plan = (name: string, timetableName: string) =>
    profile(name, [timetable(timetableName, []), timetable("X", [])]);
  const other = profile("Z", [timetable("T", [])]);
  const kept = new Map<string, Kept>([
    ["P\nT\n2.1", []],
    ["Z\nT\n2.1", []],
  ]);
  const follow = (after: Profile[]) => [
    ...keptFollowed(kept, [plan("P", "T"), other], after).keys(),
  ];
  expect(follow([plan("Q", "T"), other])).toEqual(["Q\nT\n2.1", "Z\nT\n2.1"]);
  expect(follow([plan("P", "U"), other])).toEqual(["P\nU\n2.1", "Z\nT\n2.1"]);
  expect(follow([plan("Q", "U"), other])).toEqual(["Q\nU\n2.1", "Z\nT\n2.1"]);
});

it("moves what is kept along with a renamed profile or timetable, and nothing else", () => {
  const kept = new Map<string, Kept>(
    [`${keptPrefix("P", "T")}2`, `${keptPrefix("P", "T2")}2`, `${keptPrefix("PQ", "T")}2`].map(
      (key) => [key, []],
    ),
  );
  expect([...keptRenamed(kept, keptPrefix("P"), keptPrefix("Q")).keys()]).toEqual([
    "Q\nT\n2",
    "Q\nT2\n2",
    "PQ\nT\n2",
  ]);
  expect([...keptRenamed(kept, keptPrefix("P", "T"), keptPrefix("P", "X")).keys()]).toEqual([
    "P\nX\n2",
    "P\nT2\n2",
    "PQ\nT\n2",
  ]);
});
