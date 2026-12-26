import { createRoot, createSignal, flush } from "solid-js";
import { afterEach, expect, test } from "vitest";
import { page } from "vitest/browser";

import type { Profile, Timetable } from "~/lib/model/profile";
import { emptyProfile } from "~/lib/profiles/held";
import { emptyTimetable } from "~/lib/profiles/steps";

import { createOpen } from "./open";
import { createFirstVisit, startsFirst } from "./visit";

const TIMETABLE: Timetable = emptyTimetable("T");
const EMPTY = emptyProfile("Profil");
const FULL: Profile = { ...EMPTY, timetables: [TIMETABLE] };

test("only one empty profile without lock and notes is a first visit", () => {
  const first: unknown[] = [];
  for (const count of [1, 2])
    for (const isLocked of [false, true])
      for (const timetables of [[], [TIMETABLE]])
        for (const notes of ["", "Blatt 3"]) {
          const profile = { ...EMPTY, isLocked, timetables };
          const all = [profile, { ...EMPTY, name: "B" }].slice(0, count);
          if (startsFirst(all, notes))
            first.push({ count, isLocked, timetables, notes });
        }
  expect(first).toEqual([
    { count: 1, isLocked: false, timetables: [], notes: "" },
  ]);
});

let end = () => {};
afterEach(() => end());

async function visit(start: Profile, text = "") {
  await page.viewport(1440, 900);
  return createRoot((dispose) => {
    end = dispose;
    const [profiles, setProfiles] = createSignal([start]);
    const [notes, setNotes] = createSignal(text);
    const { panels } = createOpen({
      isFirstVisit: startsFirst([start], text),
      profiles,
      shown: () => {
        throw new Error("no popup asks for it");
      },
    });
    const isFirst = createFirstVisit({ profiles, notes, panels });
    const set = async (change: () => void) => {
      change();
      flush();
      await Promise.resolve();
    };
    return {
      isFirst,
      open: panels.open,
      panels,
      setProfile: (one: Profile) => set(() => setProfiles([one])),
      setNotes: (text: string) => set(() => setNotes(text)),
    };
  });
}

test("the first timetable brings the notes beside the week, unless a panel is open", async () => {
  const one = await visit(EMPTY);
  expect(one.isFirst()).toBe(true);
  expect(one.open()).toEqual([]);
  await one.setProfile(FULL);
  expect(one.isFirst()).toBe(false);
  expect(one.open()).toEqual(["notes"]);
  end();
  const other = await visit(EMPTY);
  other.panels.show("groups", { still: true });
  await other.setProfile(FULL);
  expect(other.open()).toEqual(["groups"]);
});

test("the last timetable takes the panel along, and leads back to the welcome", async () => {
  const { open, isFirst, setProfile } = await visit(FULL);
  expect(open()).toEqual(["notes"]);
  await setProfile(EMPTY);
  expect(isFirst()).toBe(true);
  expect(open()).toEqual([]);
});

test("who writes notes keeps what is there until the panel is closed", async () => {
  const { isFirst, open, panels, setNotes } = await visit(EMPTY);
  panels.show("notes", { still: true });
  await setNotes("Blatt 3");
  expect(isFirst()).toBe(true);
  panels.hide("notes", { still: true });
  flush();
  expect(isFirst()).toBe(false);
  expect(open(), "it does not come back at once").toEqual([]);
  panels.show("notes", { still: true });
  await setNotes("");
  expect(isFirst()).toBe(false);
  expect(open()).toEqual(["notes"]);
});
