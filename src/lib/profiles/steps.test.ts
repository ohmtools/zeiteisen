import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { subjectKey } from "~/lib/groups/keys";
import { onlyIn, pressed, pressedCategory, switched } from "~/lib/groups/picks";
import { readGroup } from "~/lib/model/groups";
import { typedName, wrongWith } from "~/lib/model/names";
import { numbered } from "~/lib/model/naming";
import {
  type Profile,
  storedProfile,
  type Timetable,
} from "~/lib/model/profile";
import { profilesIn } from "~/lib/model/testing";
import {
  adopted,
  changed,
  chosen,
  emptyProfile,
  type Held,
  lockToggled,
  openIn,
  type Step,
  withEntries,
} from "./held";
import {
  copied,
  created,
  deleted,
  emptyTimetable,
  renamed,
  timetableRemoved,
  timetableRenamed,
  timetableReturned,
  undeleted,
} from "./steps";

type Entries = Timetable["entries"];

interface Given {
  profiles: unknown[];
  active: string | null;
  steps: ({ step: string } & Partial<{
    name: string;
    profile: string;
    as: string;
    from: string;
    to: string;
    timetable: string;
    group: string | null;
    category: number;
    subject: string;
    index: number;
    on: boolean;
    last: number;
    profiles: unknown[];
  }>)[];
}
interface Shown {
  active: string;
  profiles: {
    name: string;
    locked?: true;
    timetables: Record<string, number[]>;
  }[];
}

const shown = ({ profiles, open }: Held): Shown => ({
  active: open,
  profiles: profiles.map(({ name, isLocked, timetables }) => ({
    name,
    ...(isLocked && { locked: true }),
    timetables: Object.fromEntries(
      timetables.map(({ name, entries }) => [
        name,
        entries.flatMap(({ isOn }, i) => (isOn ? [i] : [])),
      ]),
    ),
  })),
});

const withOne = (profiles: Profile[]) =>
  profiles.length ? profiles : [emptyProfile("Profil")];

/** Does one step after the other, as the state does, and says what is there after each. */
function after({ profiles, active, steps }: Given) {
  const start = withOne(profilesIn(profiles));
  let now: Held = { profiles: start, open: openIn(start, active).name };
  const undos: Step[] = [];

  const take = (step: Step, undo?: (before: Held, after: Held) => Step) => {
    const next = step(now);
    if (!next) return "refused";
    if (undo) undos.push(undo(now, next));
    now = next;
    return shown(now);
  };
  /** Of the open one */
  const change = (next: (profile: Profile) => Profile) =>
    take(changed(now.open, next));
  const pick = (name: string, next: (entries: Entries) => Entries) =>
    change((profile) =>
      withEntries(profile, (one) =>
        one.name === name ? next(one.entries) : one.entries,
      ),
    );

  const does = (given: Given["steps"][number]) => {
    const { step, profile = "", from = "", timetable = "", index = 0 } = given;
    const name = typedName(given.name ?? given.to ?? "");
    const group = readGroup(given.group ?? "");
    if (
      ["create", "rename", "renameTimetable"].includes(step) &&
      wrongWith(name)
    )
      return "refused";
    switch (step) {
      case "open":
        return take(chosen(profile));
      case "create":
        return take(created(emptyProfile(name)));
      case "duplicate": {
        const names = now.profiles.map((one) => one.name);
        return take(copied(profile, given.as ?? numbered(profile, names)));
      }
      case "rename":
        return take(renamed(from, name));
      case "delete":
        return take(deleted(profile, "Profil"), (before, after) =>
          undeleted(profile, before, after),
        );
      case "lock":
        return take(lockToggled(now.open));
      case "undo":
        return take(undos.splice(-(given.last ?? 1), 1)[0]);
      case "otherTab":
        return take(() => adopted(now, withOne(profilesIn(given.profiles!))));
      case "reload":
        now = { ...now, profiles: profilesIn(now.profiles.map(storedProfile)) };
        return "refused";
      case "renameTimetable":
        return change(timetableRenamed(from, name));
      case "removeTimetable": {
        const open = now.open;
        return take(changed(open, timetableRemoved(timetable)), (before) =>
          changed(
            open,
            timetableReturned(timetable, openIn(before.profiles, open)),
          ),
        );
      }
      case "removeClass":
        return pick(timetable, (entries) => entries.toSpliced(index, 1));
      case "class":
        return pick(timetable, (entries) =>
          switched(entries, index, given.on!),
        );
      case "group":
        return pick(timetable, (entries) => pressed(entries, group));
      case "category":
        return pick(timetable, (entries) =>
          pressedCategory(entries, given.category!),
        );
      case "onlyGroup": {
        const [name, ...kinds] = given.subject!.split(" ");
        const key = subjectKey({ name, kinds: kinds as never[] });
        return pick(timetable, (entries) => onlyIn(entries, key, group));
      }
      default:
        throw new Error(`"${step}" is no step`);
    }
  };
  return { start: shown(now), steps: steps.map(does) };
}

describe.each(["groups-profiles", "groups-picks"])("%s", (file) => {
  it.each(
    reference<Given, { start: Shown; steps: (Shown | "refused")[] }>(file)
      .cases,
  )("$name", ({ given, expected }) => {
    expect(after(given)).toEqual(expected);
  });
});

it("the empty profile that came for the last one goes with whichever deletion is taken back", () => {
  const start: Held = {
    profiles: [emptyProfile("A"), emptyProfile("B")],
    open: "A",
  };
  const withoutA = deleted("A", "Profil")(start)!;
  const withoutBoth = deleted("B", "Profil")(withoutA)!;

  const withA = undeleted("A", start, withoutA)(withoutBoth)!;
  expect(shown(withA)).toEqual(
    shown({ profiles: [emptyProfile("A")], open: "A" }),
  );
  const withBoth = undeleted("B", withoutA, withoutBoth)(withA)!;
  expect(withBoth.profiles.map(({ name }) => name).toSorted()).toEqual([
    "A",
    "B",
  ]);
  expect(["A", "B"], "one that exists is open").toContain(withBoth.open);
});

it("a stand-in's name is free for the profile that it stands in for", () => {
  const start: Held = { profiles: [emptyProfile("Profil")], open: "Profil" };
  const once = deleted("Profil", "Profil")(start)!;
  const twice = deleted("Profil", "Profil")(once)!;
  const back = undeleted("Profil", start, once)(twice)!;
  expect(back.profiles[0]).toBe(start.profiles[0]);
  expect(back.profiles).toHaveLength(1);
});

it("two removed timetables that are taken back in the order they went stand where they stood", () => {
  const timetables = ["A", "B", "C"].map(emptyTimetable);
  const start: Profile = { ...emptyProfile("Profil"), timetables };
  const withoutA = timetableRemoved("A")(start);
  const withoutBoth = timetableRemoved("B")(withoutA);
  const withA = timetableReturned("A", start)(withoutBoth);
  const withBoth = timetableReturned("B", withoutA)(withA);
  expect(withBoth.timetables.map(({ name }) => name)).toEqual(["A", "B", "C"]);
});

it("what was removed earlier and is back stands on its side of what comes back after it", () => {
  const start: Profile = {
    ...emptyProfile("Profil"),
    timetables: ["A", "B", "C", "D"].map(emptyTimetable),
  };
  for (const [first, second] of [
    ["B", "C"],
    ["C", "B"],
  ]) {
    const one = timetableRemoved(first)(start);
    const both = timetableRemoved(second)(one);
    const back = timetableReturned(first, start)(both);
    const all = timetableReturned(second, one)(back);
    expect(all.timetables.map(({ name }) => name)).toEqual([
      "A",
      "B",
      "C",
      "D",
    ]);
  }
});

it("two deleted profiles that are taken back in the order they went stand where they stood", () => {
  const start: Held = {
    profiles: ["A", "B", "C"].map(emptyProfile),
    open: "C",
  };
  const withoutA = deleted("A", "Profil")(start)!;
  const withoutBoth = deleted("B", "Profil")(withoutA)!;
  const withA = undeleted("A", start, withoutA)(withoutBoth)!;
  const withBoth = undeleted("B", withoutA, withoutBoth)(withA)!;
  expect(withBoth.profiles.map(({ name }) => name)).toEqual(["A", "B", "C"]);
});

it("a deleted profile or timetable that is taken back stands where it stood, also after another one was renamed", () => {
  const start: Held = { profiles: ["A", "B"].map(emptyProfile), open: "A" };
  const withoutB = deleted("B", "Profil")(start)!;
  const withB = undeleted("B", start, withoutB)(renamed("A", "Z")(withoutB)!)!;
  expect(withB.profiles.map(({ name }) => name)).toEqual(["Z", "B"]);

  const profile: Profile = {
    ...emptyProfile("Profil"),
    timetables: ["A", "B"].map(emptyTimetable),
  };
  const { timetables } = timetableReturned(
    "B",
    profile,
  )(timetableRenamed("A", "Z")(timetableRemoved("B")(profile)));
  expect(timetables.map(({ name }) => name)).toEqual(["Z", "B"]);
});

it("what is taken back stands where it stood, whatever was renamed, deleted and taken back since, here or in another tab", () => {
  const namesOf = (named: { name: string }[]) => named.map(({ name }) => name);
  const start: Held = {
    profiles: ["A", "B", "C", "D"].map(emptyProfile),
    open: "A",
  };
  const withoutC = deleted("C", "Profil")(start)!;
  const withoutBoth = deleted("B", "Profil")(withoutC)!;
  const withE = renamed("A", "E")(withoutBoth)!;
  const withC = undeleted("C", start, withoutC)(withE)!;
  expect(namesOf(withC.profiles)).toEqual(["E", "C", "D"]);
  const withF = renamed("C", "F")(withC)!;
  const all = undeleted("B", withoutC, withoutBoth)(withF)!;
  expect(namesOf(all.profiles)).toEqual(["E", "B", "F", "D"]);

  const withoutF = deleted("F", "Profil")(all)!;
  const inAnotherTab = [
    ["E", "G", "D"],
    ["G", "D"],
    ["H", "D"],
  ].reduce<Held>(
    (now, names) => adopted(now, names.map(emptyProfile)),
    withoutF,
  );
  const back = undeleted("F", all, withoutF)(inAnotherTab)!;
  expect(namesOf(back.profiles)).toEqual(["H", "F", "D"]);
});

it("a removed timetable stands where it stood also when its profile got a new name since, here or in another tab", () => {
  const profile: Profile = {
    ...emptyProfile("Eins"),
    timetables: ["A", "B", "C", "D"].map(emptyTimetable),
  };
  const start: Held = { profiles: [profile], open: "Eins" };
  const withoutC = changed("Eins", timetableRemoved("C"))(start)!;
  const withoutBoth = changed("Eins", timetableRemoved("B"))(withoutC)!;
  const here = renamed("Eins", "Zwei")(withoutBoth)!;
  const there = adopted(here, [{ ...here.profiles[0], name: "Drei" }]);
  const withE = changed("Drei", timetableRenamed("A", "E"))(there)!;
  const [before] = withoutC.profiles;
  const withB = changed("Drei", timetableReturned("B", before))(withE)!;
  const withF = changed("Drei", timetableRenamed("B", "F"))(withB)!;
  const all = changed("Drei", timetableReturned("C", profile))(withF)!;
  expect(all.profiles[0].timetables.map(({ name }) => name)).toEqual([
    "E",
    "F",
    "C",
    "D",
  ]);
});
