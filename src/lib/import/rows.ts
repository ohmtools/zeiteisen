import type { Found } from "~/lib/links/importing";
import type { Linked } from "~/lib/links/linked";
import { hashOf } from "~/lib/model/hash";
import type { Lesson } from "~/lib/model/lesson";

/** A timetable of a link that is about to be imported */
export interface Row {
  linked: Linked;
  found: Found | undefined;
  /** `loading`: the catalog may still have it. */
  source: "here" | "catalog" | "loading" | "missing";
  isTicked: boolean;
}

/** `left`: the places of those that the user does not want */
export function rowsOf(
  linked: Linked[],
  now: {
    find: (linked: Linked) => Found | undefined;
    isSearching: boolean;
    left: ReadonlySet<number>;
  },
): Row[] {
  const nowhere = now.isSearching ? "loading" : "missing";
  return linked.map((one, place) => {
    const found = now.find(one);
    return {
      linked: one,
      found,
      source: found ? (found.lessons ? "here" : "catalog") : nowhere,
      isTicked: found !== undefined && !now.left.has(place),
    };
  });
}

/** Not while the catalog may bring another one: it would be left out without a word. */
export const canImport = (rows: Row[]) =>
  rows.some(({ isTicked }) => isTicked) &&
  rows.every(({ source }) => source !== "loading");

export const belongsTo = (linked: Linked[], lessons: Lesson[]) => {
  const own = hashOf(lessons);
  return linked.some(({ hash }) => hash === own);
};
