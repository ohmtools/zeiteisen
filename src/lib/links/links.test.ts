import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { indexOfTimetables } from "~/lib/catalog/testing";
import { lessonsIn as lessonsOfFile } from "~/lib/catalog/timetables";
import { type Profile, storedTimetable } from "~/lib/model/profile";
import {
  lesson,
  lessonsIn,
  profile,
  profileIn,
  profilesIn,
  timetable,
} from "~/lib/model/testing";
import { findingIn, imported } from "./importing";
import { profileOf } from "./known";
import { type Linked, linkedOf } from "./linked";
import { readLink } from "./reading";
import { filesFor } from "./sending";
import { isTooLong, linkOf } from "./writing";

const ROOT = "https://plan.example.org/";

const letter = (number: number) => String.fromCharCode(65 + number);

describe("a link that is written", () => {
  it.each(
    reference<unknown, { url: string; tooLong: boolean } | null>(
      "model-links-written",
    ).cases,
  )("$name", ({ given, expected }) => {
    const url = linkOf(profileIn(given), ROOT);
    expect(url ? { url, tooLong: isTooLong(url) } : null).toEqual(expected);
  });

  it.each(
    reference<{ classes: number; off: number[] }, string | null>(
      "model-links-bits",
    ).cases,
  )("the bits of $name", ({ given: { classes, off }, expected }) => {
    const entries = Array.from({ length: classes }, (_, i) => ({
      lesson: lesson(letter(Math.floor(i / 26)) + letter(i % 26)),
      isOn: !off.includes(i),
    }));
    expect(linkedOf(entries).bits ?? null).toBe(expected);
  });

  it("ends with a letter or a digit: Android and Markdown leave a - or _ at the end out of a link", () => {
    const links = Array.from({ length: 300 }, (_, i) =>
      linkOf(profile("P", [timetable("T", [lesson(`A${i}`)])]), ROOT)!,
    );
    expect(links.filter((link) => !/[a-z\d]$/i.test(link))).toEqual([]);
  });

  it("is too long from 137 timetables on", () => {
    const linkWith = (count: number) => {
      const timetables = Array.from({ length: count }, () =>
        timetable("T", [lesson("A")]),
      );
      return linkOf(profile("P", timetables), ROOT)!;
    };
    const lengthOf = (link: string) => link.split("#")[1].length;
    expect([136, 137].map(linkWith).map(lengthOf)).toEqual([1499, 1510]);
    expect([136, 137].map(linkWith).map(isTooLong)).toEqual([false, true]);
  });
});

it.each(reference<string, Linked[] | null>("model-links-read").cases)(
  "a link that is read: $name",
  ({ given, expected }) => expect(readLink(given) ?? null).toEqual(expected),
);

describe("a link that is read, with its version first as before or last", () => {
  const LINKED = [{ hash: "3GeMotO-", bits: "2A" }, { hash: "mzxJ4p__" }];
  const TIMETABLES = "t=3GeMotO-.2A&t=mzxJ4p__";

  it.each([`v=1&${TIMETABLES}`, `${TIMETABLES}&v=1`])("%s", (query) => {
    for (const text of [
      `${ROOT}s/#${query}`,
      `#${query}`,
      query,
      `Zu #1: ${ROOT}s/#${query}`,
      `Mein #Plan: ${ROOT}s/#${query}. Bis #morgen!`,
      `[Plan](${ROOT}s/#${query})`,
    ])
      expect(readLink(text), text).toEqual(LINKED);
  });

  it("is none once a program has cut its end off", () => {
    const link = `${ROOT}s/#${TIMETABLES}&v=1`;
    for (let end = link.indexOf("#"); end < link.length; end++)
      expect(readLink(link.slice(0, end)), link.slice(0, end)).toBeUndefined();
  });
});

it.each(
  reference<
    { link: string; profiles: unknown[]; active: string },
    { asks: boolean; opens: string | null }
  >("model-links-known").cases,
)("a link that is opened: $name", ({ given, expected }) => {
  const profiles = profilesIn(given.profiles);
  const open = profiles.find(({ name }) => name === given.active);
  const linked = readLink(given.link);
  const known = linked && profileOf(linked, profiles, open);
  expect({
    asks: !!linked && !known,
    opens: known && known !== open ? known.name : null,
  }).toEqual(expected);
});

describe("a link that is imported", () => {
  interface Given {
    link: string;
    profiles: unknown[];
    uploaded: { name: string; classes: unknown[] }[];
    catalog: Record<string, { listed: string; answers: unknown }>;
  }
  interface Expected {
    found: { hash: string; from: string | null }[];
    timetables: unknown[];
    missing: string[];
  }

  it.each(reference<Given, Expected>("model-links-imported").cases)(
    "$name",
    async ({ given, expected }) => {
      const linked = readLink(given.link)!;
      const foundOf = findingIn(
        profilesIn(given.profiles),
        given.uploaded.map(({ name, classes }) => ({
          name,
          lessons: lessonsIn(classes),
        })),
        indexOfTimetables(
          Object.fromEntries(
            Object.entries(given.catalog).map(([path, { listed }]) => [
              path,
              listed,
            ]),
          ),
        ),
      );
      const chosen = linked.map((one) => ({
        linked: one,
        found: foundOf(one),
      }));
      const fromOf = (found: ReturnType<typeof foundOf>) => {
        if (!found) return null;
        return found.lessons ? "device" : found.origin.path;
      };
      expect(
        chosen.map(({ linked, found }) => ({
          hash: linked.hash,
          from: fromOf(found),
        })),
      ).toEqual(expected.found);

      const { timetables, missing } = await imported(
        chosen,
        async (file) => lessonsOfFile(given.catalog[file.path].answers, file),
        "Neuer Stundenplan",
      );
      expect(
        JSON.parse(JSON.stringify(timetables.map(storedTimetable))),
      ).toEqual(expected.timetables);
      expect(missing.map(({ hash }) => hash)).toEqual(expected.missing);
    },
  );
});

it.each(
  reference<
    {
      profile: unknown;
      catalog: Record<string, string>;
      ownCatalog: boolean;
    },
    string[]
  >("model-links-warned").cases,
)("files to send along: $name", ({ given, expected }) => {
  const profile: Profile = profileIn(given.profile);
  expect(
    filesFor(profile, indexOfTimetables(given.catalog), given.ownCatalog).map(
      ({ name }) => name,
    ),
  ).toEqual(expected);
});

it("a pasted text of any length is judged, too", () =>
  expect(readLink("x".repeat(20_000_000))).toBeUndefined());
