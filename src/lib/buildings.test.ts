import { expect, it } from "vitest";

import { reference } from "../../test/reference";
import { buildingOf, locationsIn } from "./buildings";
import type { Catalog } from "./model/catalog";
import { LOCATIONS } from "./storage";

const { cases } = reference<
  { room: string; held: Catalog; own: { locations: unknown } },
  object | null
>("model-buildings");

it.each(cases)("$name", ({ given: { room, held, own }, expected }) => {
  const locations =
    LOCATIONS.read(JSON.stringify(own.locations)) ?? locationsIn(held);
  const { code, ...known } = buildingOf(room, locations) ?? {};
  expect(code === undefined ? null : known).toEqual(expected);
});
