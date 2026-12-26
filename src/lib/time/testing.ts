import { afterAll, beforeAll, describe } from "vitest";

import type { Moment } from "~/lib/days";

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
