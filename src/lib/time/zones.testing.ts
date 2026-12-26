import { afterAll, beforeAll, describe } from "vitest";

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
