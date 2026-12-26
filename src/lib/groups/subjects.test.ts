import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { writtenGroup } from "~/lib/model/groups";
import { profileIn } from "~/lib/model/stored.testing";
import { say as sayLate } from "~/lib/time/testing";
import { say } from "./saying.testing";
import { found, isUsed, kindsOf, lineOf, listed, problemOf } from "./subjects";
import { type Cell, treeOf } from "./tree";

interface Given {
  timetable: unknown;
  category: number | null;
  search: string;
}
interface Listed {
  name: string;
  kinds: string;
  used: string[];
  others: string[];
  hint: string | null;
  lines: Record<string, string>;
}

const names = (cells: Cell[]) =>
  cells.flatMap(({ group }) => (group ? [writtenGroup(group)] : []));

function listedIn(
  { timetable, category, search }: Given,
  language: "de" | "en",
): Listed[] {
  const [{ entries }] = profileIn({
    name: "P",
    timetables: [timetable],
  }).timetables;
  const shown = treeOf(entries).find(({ size }) => size === category)!;
  return found(listed(shown, entries), search).map((subject) => {
    const problem = problemOf(subject);
    return {
      name: subject.name,
      kinds: kindsOf(subject),
      used: names(subject.cells.filter(isUsed)),
      others: names(subject.cells.filter((cell) => !isUsed(cell))),
      hint: problem ? say[language](problem) : null,
      lines: Object.fromEntries(
        subject.cells
          .flatMap(({ places }) => places)
          .map((place) => [
            place,
            lineOf(entries[place].lesson, sayLate[language]),
          ]),
      ),
    };
  });
}

describe("the subjects of a category", () => {
  it.each(
    reference<Given, { de: Listed[]; en: Listed[] }>("groups-subjects").cases,
  )("$name", ({ given, expected }) => {
    expect({ de: listedIn(given, "de"), en: listedIn(given, "en") }).toEqual(
      expected,
    );
  });
});
