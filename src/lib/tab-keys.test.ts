import { expect, it } from "vitest";

import { reference } from "../../test/reference";
import { pickedByKey } from "./tab-keys";
import { type Column, COLUMNS } from "./model/lesson";

it.each(
  reference<{ day: Column; key: string }, Column | null>("grid-day-keys").cases,
)("$name", ({ given: { day, key }, expected }) =>
  expect(pickedByKey(COLUMNS, day, key)).toBe(expected),
);
