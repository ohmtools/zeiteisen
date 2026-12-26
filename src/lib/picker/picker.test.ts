import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { indexOf } from "~/lib/catalog/testing";
import { sayGroups } from "~/lib/testing";
import { hashOf } from "~/lib/model/hash";
import { lessonsIn, profilesIn } from "~/lib/model/testing";
import {
  type Added,
  choicesOf,
  contentOf,
  found,
  isBlocked,
  isHeld,
  namesOf,
  pickedOf,
  type Picking,
  withPicked,
} from "./choices";
import { sectionsOf, statusOf } from "./rows";

interface Given {
  catalog?: Record<string, unknown[]>;
  modified?: string;
  profiles?: { name: string }[];
  into?: string;
  uploaded?: { name: string; subjects: unknown[] }[];
  empty?: number;
  search?: string;
  picked?: string[];
}
interface Shown {
  sections: {
    title: string | null;
    rows: { name: string; status: string; blocked?: true }[];
  }[];
  adds: string[];
}

const idOf = (picked: string) => {
  if (/^(upload|empty) \d+$/.test(picked)) return picked;
  const [profile, name] = picked.split(": ");
  return name
    ? `profile ${JSON.stringify([profile, name])}`
    : `catalog ${picked}.timetable`;
};

function shown(given: Given, language: "de" | "en"): Shown {
  const { catalog = {}, uploaded = [], empty = 0, search = "" } = given;
  const nameless = sayGroups[language]("newTimetableName");
  const profiles = profilesIn(given.profiles ?? []);
  const into = profiles.find(({ name }) => name === given.into);
  const added: Added[] = [
    ...uploaded.map(({ name, subjects }, i) => ({
      kind: "file" as const,
      id: `upload ${i}`,
      name,
      lessons: lessonsIn(subjects),
    })),
    ...Array.from({ length: empty }, (_, i) => ({
      kind: "empty" as const,
      id: `empty ${i}`,
      name: nameless,
    })),
  ];
  const picking: Picking = {
    choices: choicesOf({
      added,
      index: indexOf(
        Object.entries(catalog).map(([path, subjects]) => ({
          path: `timetables/${path}.timetable`,
          kind: "timetables",
          hash: hashOf(lessonsIn(subjects)),
          ...(given.modified && { modified: given.modified }),
        })),
      ),
      profiles: profiles.filter((profile) => profile !== into),
    }),
    held: into?.timetables.map(contentOf) ?? [],
    picked: [],
  };
  const picks = (given.picked ?? []).flatMap((picked) =>
    picked === "uploads" ? uploaded.map((_, i) => `upload ${i}`) : idOf(picked),
  );
  for (const id of picks) picking.picked = withPicked(id, picking);

  const picked = pickedOf(picking);
  const taken = into?.timetables.map(({ name }) => name) ?? [];
  const adds = namesOf(picked, taken, nameless);
  return {
    sections: sectionsOf(
      found(picking.choices, search),
      sayGroups[language],
    ).map(({ heading = null, choices }) => ({
      title: heading,
      rows: choices.map((choice) => ({
        name: choice.name,
        status: statusOf(
          choice,
          {
            isHeld: isHeld(choice, picking),
            name: adds[picked.indexOf(choice)],
          },
          sayGroups[language],
          language,
        ),
        ...(isBlocked(choice, picking) && { blocked: true }),
      })),
    })),
    adds,
  };
}

describe("what the picker offers", () => {
  it.each(reference<Given, { de: Shown; en: Shown }>("groups-picker").cases)(
    "$name",
    ({ given, expected }) => {
      expect({ de: shown(given, "de"), en: shown(given, "en") }).toEqual(
        expected,
      );
    },
  );
});

it("the search finds an umlaut in two parts, as in the file names of a Mac", () => {
  const choices = choicesOf({
    added: [],
    index: indexOf([
      {
        path: `timetables/${"Übung".normalize("NFD")}.timetable`,
        kind: "timetables",
        hash: "1",
      },
    ]),
    profiles: [],
  });
  expect(found(choices, "übung")).toEqual(choices);
  expect(found(choices, "übung".normalize("NFD"))).toEqual(choices);
  expect(found(choices, "Ubung")).toEqual([]);
});

it("a folder with a name of any length does not stop the app", () => {
  const folder = "a".repeat(200_000);
  const [choice] = choicesOf({
    added: [],
    index: indexOf([
      {
        path: `timetables/${folder}/b.timetable`,
        kind: "timetables",
        hash: "1",
      },
    ]),
    profiles: [],
  });
  expect(choice).toMatchObject({ folder, name: "b" });
});
