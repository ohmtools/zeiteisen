import { createRoot, flush } from "solid-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { pressed } from "~/lib/groups/picks";
import type { Profile } from "~/lib/model/profile";
import { lessonIn } from "~/lib/model/stored.testing";
import { openIn, withEntries } from "~/lib/profiles/held";
import {
  copied,
  created,
  deleted,
  renamed,
  undeleted,
} from "~/lib/profiles/steps";
import { ACTIVE, PROFILES } from "~/lib/storage";

import { createProfiles, type Profiles } from "./profiles";
import { isRefusing } from "./stored";

const lesson = (name: string) =>
  lessonIn({
    repeat: {
      type: "A",
      day: "monday",
      startTime: { hour: 8, minute: 0 },
      endTime: { hour: 9, minute: 30 },
    },
    name,
    kind: ["Ue"],
    group: { category: 2, index: 1 },
  });
const profile = (name: string): Profile => ({
  name,
  isLocked: false,
  timetables: [
    {
      name: "T1",
      origin: { kind: "local" },
      rejected: [],
      entries: [
        { lesson: lesson("MA3"), isOn: true },
        { lesson: lesson("TM"), isOn: false },
      ],
    },
  ],
});

const store = (profiles: Profile[], open?: string) => {
  localStorage.setItem(PROFILES.key, PROFILES.write(profiles));
  if (open) localStorage.setItem(ACTIVE.key, ACTIVE.write(open));
};
const stored = () => {
  const profiles = PROFILES.read(localStorage.getItem(PROFILES.key));
  const open = ACTIVE.read(localStorage.getItem(ACTIVE.key));
  return { profiles, names: profiles.map(({ name }) => name), open };
};
const asAnotherTab = (profiles: Profile[]) => {
  store(profiles);
  dispatchEvent(new StorageEvent("storage", { key: PROFILES.key }));
  flush();
};

let ends: (() => void)[] = [];
function start(): Profiles {
  const profiles = createRoot((end) => {
    ends.push(end);
    return createProfiles();
  });
  flush();
  return profiles;
}
const press = (one: Profile) =>
  withEntries(one, ({ entries }) => pressed(entries, entries[0].lesson.group));
const isOn = (one: Profile) =>
  one.timetables[0].entries.map(({ isOn }) => isOn);
const shown = ({ all, open }: Profiles) => {
  flush();
  return { names: all().map(({ name }) => name), open: open().name };
};

beforeEach(() => localStorage.clear());
afterEach(() => {
  for (const end of ends) end();
  ends = [];
  localStorage.clear();
});

it("opens the stored one, else the first", () => {
  store([profile("A"), profile("B")], "B");
  expect(start().open().name).toBe("B");
  store([profile("A"), profile("B")], "gone");
  expect(start().open().name).toBe("A");
});

it("a new device gets an empty profile, stored at once", () => {
  const profiles = start();
  const [{ name }] = profiles.all();
  expect(stored()).toMatchObject({ names: [name], open: name });
  profiles.apply(created(profile("A")));
  expect(shown(profiles)).toEqual({ names: [name, "A"], open: "A" });
  expect(stored()).toMatchObject({ names: [name, "A"], open: "A" });
});

it("what cannot be read is not written over before the first change", () => {
  localStorage.setItem(PROFILES.key, "{");
  const profiles = start();
  const [{ name }] = profiles.all();
  profiles.choose(name);
  expect(localStorage.getItem(PROFILES.key)).toBe("{");
  profiles.change((one) => ({ ...one, timetables: profile("A").timetables }));
  expect(stored().names).toEqual([name]);
});

it("a storage that refuses is no news at the start", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("denied");
  });
  expect(start().all()).toHaveLength(1);
  expect(isRefusing()).toBe(false);
});

it("does several things in one press, each on what the one before made", () => {
  store([profile("A"), profile("B")], "B");
  const profiles = start();
  profiles.apply(renamed("B", "C"));
  profiles.toggleLock();
  expect(shown(profiles)).toEqual({ names: ["A", "C"], open: "C" });
  expect(profiles.open().isLocked).toBe(true);
  expect(profiles.all()[0].isLocked).toBe(false);
  expect(profiles.change(press)).toBe(false);
  expect(profiles.changeIn("A", press)).toBe(true);
  expect(profiles.changeIn("gone", press)).toBe(false);
  expect(stored().profiles.map(isOn)).toEqual([
    [false, false],
    [true, false],
  ]);
});

it("opening another one writes no profile", () => {
  store([profile("A"), profile("B")]);
  const profiles = start();
  const write = vi.spyOn(Storage.prototype, "setItem");
  profiles.choose("B");
  expect(write.mock.calls).toEqual([[ACTIVE.key, '"B"']]);
});

it("another tab's profiles arrive, what is remembered of a group stays", () => {
  store([profile("A"), profile("B")], "A");
  const profiles = start();
  profiles.change(press);
  flush();
  expect(isOn(profiles.open())).toEqual([false, false]);
  const [a, b] = stored().profiles;
  asAnotherTab([{ ...a, name: "New" }, b]);
  expect(shown(profiles)).toEqual({ names: ["New", "B"], open: "New" });
  profiles.change(press);
  flush();
  expect(isOn(profiles.open())).toEqual([true, false]);

  asAnotherTab([b]);
  expect(shown(profiles).open).toBe("B");
});

it("undoes a deletion in what another tab has stored since", () => {
  store([profile("A"), profile("B")], "B");
  const profiles = start();
  const done = profiles.apply(deleted("B", "Profile"));
  if (!done) throw new Error("not deleted");
  asAnotherTab([profile("A"), profile("C")]);
  const undo = () => profiles.apply(undeleted("B", done.before, done.after));
  expect(undo()).toBeDefined();
  expect(shown(profiles)).toEqual({ names: ["A", "B", "C"], open: "B" });
  expect(undo()).toBeUndefined();
  expect(stored()).toMatchObject({ names: ["A", "B", "C"], open: "B" });
});

// Whichever of the two the browser refuses
it.each([PROFILES.key, ACTIVE.key])(
  "whatever is done, the stored name is that of a stored profile: %s refused",
  (refused) => {
    store([profile("A"), profile("B")], "B");
    const profiles = start();
    const steps = [
      () => profiles.apply(copied("B", "B 2")),
      () => profiles.toggleLock(),
      () => profiles.choose("A"),
      () => profiles.apply(renamed("A", "A 2")),
      () => profiles.apply(deleted("A 2", "Profile")),
    ];
    const { setItem } = Storage.prototype;
    const isWhole = () => {
      const { profiles, open } = stored();
      return openIn(profiles, open).name === open;
    };
    let isFull = true;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key,
      value,
    ) {
      if (isFull && key === refused) throw new Error("full");
      setItem.call(this, key, value);
    });
    for (const step of steps) {
      step();
      flush();
      expect(isWhole()).toBe(true);
    }
    expect(isRefusing()).toBe(true);
    expect(shown(profiles)).toEqual({ names: ["B", "B 2"], open: "B" });
    isFull = false;
    profiles.toggleLock();
    flush();
    expect(isRefusing()).toBe(false);
    expect(stored()).toMatchObject({ names: ["B", "B 2"], open: "B" });
  },
);
