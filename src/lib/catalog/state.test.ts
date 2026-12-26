import { expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { CatalogMode } from "~/lib/model/catalog";
import type { Timetable } from "~/lib/model/profile";
import {
  type Asked,
  dropsCatalog,
  isSearching,
  isUnreachable,
  type Setting,
  type Standing,
  standingOf,
} from "./state";
import { indexOf } from "./testing";

it.each(
  reference<{ before: Setting; after: Setting }, boolean>(
    "data-catalog-changes",
  ).cases,
)("a change drops the catalog: $name", ({ given, expected }) =>
  expect(dropsCatalog(given.before, given.after)).toBe(expected),
);

it.each(
  reference<
    Setting & { asked: Asked | null; indexHeld: boolean },
    { searching: boolean; unreachable: boolean }
  >("data-catalog-reach").cases,
)("reach: $name", ({ given, expected }) => {
  const { asked, indexHeld, ...setting } = given;
  expect({
    searching: isSearching(setting, asked),
    unreachable: isUnreachable(setting, asked, indexHeld ? indexOf([]) : null),
  }).toEqual(expected);
});

it.each(
  reference<
    {
      timetable: Pick<Timetable, "origin" | "rejected"> & { hash: string };
      index: unknown[] | null;
      online: boolean;
      mode: CatalogMode;
      answer: "waiting" | "ok" | "failed";
    },
    Standing
  >("data-catalog-status").cases,
)("standing: $name", ({ given, expected }) => {
  const { timetable, index, online, mode, answer } = given;
  expect(
    standingOf(timetable, timetable.hash, {
      setting: { mode, url: null },
      isOnline: online,
      index: index && indexOf(index),
      asked: answer === "waiting" ? null : { url: null, ok: answer === "ok" },
    }),
  ).toBe(expected);
});
