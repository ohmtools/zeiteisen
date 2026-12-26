import type { Group } from "~/lib/model/groups";
import type { Entry } from "~/lib/model/profile";
import { groupKey } from "./keys";

/** How much of something is on */
export type Share = "all" | "some" | "none";

/** A group of a timetable */
export interface Cell {
  /** None: the classes without a group */
  group: Group | undefined;
  /** Where its classes stand in the timetable; it may have none. */
  places: number[];
  share: Share;
}

export interface Category {
  /** `null`: the one of the classes without a group */
  size: number | null;
  /** Each of its groups, in their order */
  cells: Cell[];
}

export function shareOf(isOn: boolean[]): Share {
  if (!isOn.includes(true)) return "none";
  return isOn.includes(false) ? "some" : "all";
}

export const cellOf = (
  group: Group | undefined,
  places: number[],
  entries: Entry[],
): Cell => ({
  group,
  places,
  share: shareOf(places.map((place) => entries[place].isOn)),
});

/** Classes without a group first, then the categories by size */
export function treeOf(entries: Entry[]): Category[] {
  const places = new Map<string, number[]>();
  for (const [place, { lesson }] of entries.entries()) {
    const key = groupKey(lesson);
    places.set(key, [...(places.get(key) ?? []), place]);
  }
  const cell = (group?: Group) =>
    cellOf(group, places.get(groupKey({ group })) ?? [], entries);
  const sizes = new Set(
    entries.map(({ lesson }) => lesson.group?.category ?? 0),
  );
  return [...sizes]
    .toSorted((a, b) => a - b)
    .map((size) =>
      size === 0
        ? { size: null, cells: [cell()] }
        : {
            size,
            cells: Array.from({ length: size }, (_, i) =>
              cell({ category: size, index: i + 1 }),
            ),
          },
    );
}

/** What the button for a whole category stands at. There is none where less than two groups have classes. */
export function shareOfCategory({ cells }: Category): Share | undefined {
  const filled = cells.filter(({ places }) => places.length > 0);
  return filled.length < 2
    ? undefined
    : shareOf(filled.map(({ share }) => share !== "none"));
}

/** The groups that are on in part. The classes without one have no name to say. */
export const partlyOn = ({ cells }: Category): Group[] =>
  cells.flatMap(({ group, share }) =>
    group && share === "some" ? [group] : [],
  );

export const isNothingOn = ({ cells }: Category) =>
  cells.every(({ share }) => share === "none");
