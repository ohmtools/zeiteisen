import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { say as sayGroups } from "~/lib/groups/saying.testing";
import { say } from "~/lib/model/saying.testing";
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
          judged(typed, others, say[language], {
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
  expect(judged(" ", [], say.de, { taken: "", empty: "Leer" })).toEqual({
    name: "",
    isUsable: false,
    message: "Leer",
  }));
