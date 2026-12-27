import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Lesson } from "~/lib/model/lesson";
import type { Profile } from "~/lib/model/profile";
import { profilesIn } from "~/lib/model/testing";
import { createDates } from "./dates";
import { type Followed, follow } from "./follow";
import { SEMESTER } from "./testing";

interface Given {
  text: string;
  before: string;
  after: string;
  editedIn: string | null;
}

const { cases, plans } = reference<Given, Followed>("notes-follow");
const planOf = (name: string) =>
  profilesIn((plans as Record<string, unknown[]>)[name]);
const dates = createDates(SEMESTER, "2026-10-25");

describe("links follow a class", () => {
  it.each(cases)("$name", ({ given, expected }) => {
    const { text, before, after, editedIn } = given;
    const change = {
      before: planOf(before),
      after: planOf(after),
      editedIn: editedIn ?? undefined,
    };
    expect(follow(text, change, dates)).toEqual(expected);
  });

  /** The profile "Main", where its only class has changed */
  const changed = (change: Partial<Lesson>, isOn = true): Profile[] =>
    planOf("exercise alone").map((profile) => ({
      ...profile,
      timetables: profile.timetables.map((timetable) => ({
        ...timetable,
        entries: timetable.entries.map(({ lesson }) => ({
          lesson: { ...lesson, ...change },
          isOn,
        })),
      })),
    }));
  const [{ timetables }] = planOf("exercise alone");
  const { when } = timetables[0].entries[0].lesson;
  if (when.rhythm === "I") throw new Error("weekly it is");
  const before = changed({});
  const followIn = (text: string, after: Profile[]) =>
    follow(text, { before, after, editedIn: "Main" }, dates);

  it("to a new name, though none of the days fits any more", () => {
    const after = changed({ name: "M", when: { ...when, column: "tuesday" } });
    expect(
      followIn("@[2026-10-26 08:00 MA3 Ue 2.1] @[2026-10-26+ MA3]", after),
    ).toEqual({
      text: "@[2026-10-26 08:00 M Ue 2.1] @[2026-10-26+ M]",
      moved: 2,
      lost: 1,
    });
  });

  it("however its umlauts are stored, and keep them as they were typed", () => {
    const [name, inTwo] = ["ÜT", "ÜT".normalize("NFD")];
    const link = (clock: string) => `@[2026-10-26 ${clock} ${inTwo} Ue 2.1]`;
    const change = {
      before: changed({ name }),
      after: changed({ name, when: { ...when, start: 570 } }),
      editedIn: "Main",
    };
    expect(follow(link("08:00"), change, dates)).toEqual({
      text: link("09:30"),
      moved: 1,
      lost: 0,
    });
  });

  it("as long as it is held at the new time on all of the days", () => {
    const { start: _, ...slot } = when;
    const at = (day: string, start: number) => ({ ...slot, day, start });
    const after = changed({
      when: {
        rhythm: "I",
        dates: [
          at("2026-10-26", 570),
          at("2026-11-02", 570),
          at("2026-11-09", 600),
        ],
      },
    });
    expect(
      followIn(
        "@[2026-10-26 2026-11-02 08:00 MA3 Ue 2.1] @[2026-11-02 2026-11-09 08:00 MA3 Ue 2.1]",
        after,
      ),
    ).toEqual({
      text: "@[2026-10-26 2026-11-02 09:30 MA3 Ue 2.1] @[2026-11-02 2026-11-09 08:00 MA3 Ue 2.1]",
      moved: 1,
      lost: 1,
    });
  });

  it("keeping the label as it was typed where it fits all the same", () => {
    const after = changed({ when: { ...when, start: 570 } });
    expect(
      followIn("@[ma3 2026-10-26 8:00 2.1 UE] @[2.1 ma3]", after),
    ).toMatchObject({ text: "@[2026-10-26 09:30 ma3 2.1 UE] @[2.1 ma3]" });
  });

  it("although one of the same name is there that is off", () => {
    const more = (profiles: Profile[], isOn: boolean) =>
      profiles.map((profile) => ({
        ...profile,
        timetables: profile.timetables.map((timetable) => ({
          ...timetable,
          entries: [
            ...timetable.entries,
            {
              lesson: {
                ...timetables[0].entries[0].lesson,
                group: { category: 2, index: 2 },
              },
              isOn,
            },
          ],
        })),
      }));
    const change = (isOn: boolean) => ({
      before: more(before, isOn),
      after: more(changed({ name: "M" }), isOn),
      editedIn: "Main",
    });
    expect(follow("@[MA3]", change(false), dates).text).toBe("@[M]");
    expect(follow("@[MA3]", change(true), dates).text).toBe("@[MA3]");
  });
});
