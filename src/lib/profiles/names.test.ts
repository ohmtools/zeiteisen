import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { sayGroups, sayModel } from "~/lib/testing";
import { judged } from "./names";

interface Expected {
  name: string;
  valid: boolean;
  message: { de: string; en: string } | null;
}

describe("the name of a new profile", () => {
  const others = ["Plan A", "Größe", "Profil"];

  it.each(reference<{ typed: string }, Expected>("groups-names").cases)(
    "$name",
    ({ given: { typed }, expected }) => {
      for (const language of ["de", "en"] as const)
        expect(
          judged(typed, others, sayModel[language], {
            taken: sayGroups[language]("profileNameTaken"),
          }),
        ).toEqual({
          name: expected.name,
          isUsable: expected.valid,
          message: expected.message?.[language],
        });
    },
  );
});

it("without a name a timetable says so", () =>
  expect(judged(" ", [], sayModel.de, { taken: "", empty: "Leer" })).toEqual({
    name: "",
    isUsable: false,
    message: "Leer",
  }));

it("a name of which nothing can be seen is none", () => {
  // Zero width spaces and marks of direction, as they come along with a copied text
  for (const typed of ["\u200b", "\u200e\u2060 "])
    expect(
      judged(typed, [], sayModel.de, { taken: "" }).isUsable,
      JSON.stringify(typed),
    ).toBe(false);
});
