import {
  COLUMNS,
  inOrderOfDates,
  KINDS,
  type Lesson,
  type Slot,
  WEEKLY_RHYTHMS,
} from "./lesson";
import type { Profile } from "./profile";

/** The same numbers from 0 to below 1 for the same seed (mulberry32) */
function numbersOf(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}

const TEXTS = [
  "KA.101",
  " ",
  "Übung für Größen",
  "it's",
  "'",
  "a' b",
  '"\\{}[],:',
  "😀\n",
  "\u2028",
  "ü".normalize("NFD"),
];

/** Profiles of all that may be stored, the same for the same seed */
export function randomProfiles(seed: number): Profile[] {
  const next = numbersOf(seed);
  const below = (count: number) => Math.floor(next() * count);
  const oneOf = <T>(values: readonly T[]) => values[below(values.length)];
  const some = <T>(most: number, make: (i: number) => T) =>
    Array.from({ length: below(most + 1) }, (_, i) => make(i));
  const perhaps = <T extends object>(value: T) => (below(2) ? value : {});

  const slot = (): Slot => {
    const start = below(24 * 60 - 1);
    return {
      start,
      end: start + 1 + below(24 * 60 - 1 - start),
      room: below(2) ? oneOf(TEXTS) : "",
      lecturer: below(2) ? oneOf(TEXTS) : "",
    };
  };
  const day = () =>
    `${2026 + below(2)}-${10 + below(3)}-${String(1 + below(30)).padStart(2, "0")}`;
  const category = () => 1 + below(99);
  const lesson = (): Lesson => {
    const parts = category();
    return {
      name: oneOf(TEXTS),
      kinds: [oneOf(KINDS), ...some(2, () => oneOf(KINDS))],
      ...perhaps({ degreeProgram: oneOf(TEXTS) }),
      ...perhaps({ group: { category: parts, index: 1 + below(parts) } }),
      ...perhaps({ note: below(4) ? oneOf(TEXTS) : "" }),
      isOnDemand: below(2) === 0,
      when: below(3)
        ? { rhythm: oneOf(WEEKLY_RHYTHMS), column: oneOf(COLUMNS), ...slot() }
        : {
            rhythm: "I",
            dates: inOrderOfDates([
              { day: day(), ...slot() },
              ...some(4, () => ({ day: day(), ...slot() })),
            ]),
          },
    };
  };
  return some(3, (i) => ({
    name: `Plan ${i}`,
    isLocked: below(2) === 0,
    timetables: some(3, (j) => ({
      name: `${oneOf(TEXTS)}${j}`,
      origin: below(2)
        ? { kind: "local" }
        : { kind: "catalog", path: oneOf(TEXTS) },
      rejected: some(2, () => oneOf(TEXTS)),
      entries: some(8, () => ({ lesson: lesson(), isOn: below(2) === 0 })),
    })),
  }));
}
