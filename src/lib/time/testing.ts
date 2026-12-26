import { resolveTemplate } from "@solid-primitives/i18n";
import { afterAll, beforeAll, describe } from "vitest";

import type { Moment } from "~/lib/days";
import { lessonIn, profileIn } from "~/lib/model/stored.testing";
import texts from "~/lib/texts/time.json";
import lateTexts from "~/lib/texts/time-late.json";
import type { SayLate } from "./say";

/** In Santiago summer time begins at midnight, Apia is 13 hours ahead. */
const ZONES = [
  "Europe/Berlin",
  "America/New_York",
  "Asia/Tokyo",
  "America/Santiago",
  "Pacific/Apia",
];

export function setZone(zone: string | undefined) {
  if (zone) process.env.TZ = zone;
  else delete process.env.TZ;
}

/** Runs the tests with a device in each of the zones. */
export const inEveryZone = (tests: () => void) =>
  describe.each(ZONES)("in %s", (zone) => {
    const before = process.env.TZ;
    beforeAll(() => setZone(zone));
    afterAll(() => setZone(before));
    tests();
  });

/** "2026-10-27T09:30" as the clock on the wall */
export const momentAt = (text: string): Moment => {
  const [day, clock] = text.split("T");
  return { day, minutes: minutesOf(clock) };
};

/** "09:30" is 570. */
export const minutesOf = (clock: string) => {
  const [hours, minutes] = clock.split(":").map(Number);
  return hours * 60 + minutes;
};

/** 570 is "09:30". */
export const clock = (minutes: number) =>
  [Math.floor(minutes / 60), minutes % 60]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");

/** When a class meets, from its stored form */
export const whenOf = (repeat: unknown) =>
  lessonIn({ repeat, name: "A", kind: ["SU"] }).when;

export const timetablesOf = (stored: unknown) =>
  profileIn({ name: "Plan A", timetables: stored }).timetables;

const sayIn =
  (language: "de" | "en"): SayLate =>
  (key, values = {}) => {
    const text = { ...texts, ...lateTexts }[key][language];
    if (typeof text !== "string") throw new Error(`${key} depends on a number`);
    return resolveTemplate(text, values);
  };

export const say = { de: sayIn("de"), en: sayIn("en") };
