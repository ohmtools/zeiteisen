import { expect, it } from "vitest";

import { reference } from "../../../test/reference";
import type { Day } from "~/lib/days";
import { inEveryZone, minutesOf } from "~/lib/time/testing";
import { inBerlin } from "./berlin";

const { cases } = reference<{ date: Day; time: string }, string>("time-clock");

inEveryZone(() =>
  it.each(cases)("$name in Berlin", ({ given: { date, time }, expected }) =>
    expect(inBerlin(date, minutesOf(time)).toString()).toBe(expected),
  ),
);
