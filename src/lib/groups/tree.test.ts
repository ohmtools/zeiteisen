import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { writtenGroup } from "~/lib/model/groups";
import { byName } from "~/lib/model/naming";
import { profileIn } from "~/lib/model/stored.testing";
import {
  isNothingOn,
  partlyOn,
  type Share,
  shareOfCategory,
  treeOf,
} from "./tree";

interface Tree {
  name: string;
  categories: {
    category: number | null;
    switch: Share | null;
    cells: {
      group: string | null;
      classes: number[];
      state: "all" | "partial" | "none";
    }[];
    partly: string[];
    nothing: boolean;
  }[];
}

describe("the groups of the timetables", () => {
  it.each(reference<{ timetables: unknown[] }, Tree[]>("groups-tree").cases)(
    "$name",
    ({ given, expected }) => {
      const { timetables } = profileIn({ name: "P", ...given });
      const trees = timetables
        .toSorted((a, b) => byName(a.name, b.name))
        .map(({ name, entries }): Tree => ({
          name,
          categories: treeOf(entries).map((category) => ({
            category: category.size,
            switch: shareOfCategory(category) ?? null,
            cells: category.cells.map(({ group, places, share }) => ({
              group: group ? writtenGroup(group) : null,
              classes: places,
              state: share === "some" ? "partial" : share,
            })),
            partly: partlyOn(category).map(writtenGroup),
            nothing: isNothingOn(category),
          })),
        }));
      expect(trees).toEqual(expected);
    },
  );
});
