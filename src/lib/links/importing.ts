import { type Offer, offersIn } from "~/lib/catalog/entries";
import type { TimetableFile } from "~/lib/files/own-files";
import type { CatalogFile, CatalogIndex } from "~/lib/model/catalog";
import { hashOf, inOrder } from "~/lib/model/hash";
import type { Lesson } from "~/lib/model/lesson";
import { allNumbered, repaired } from "~/lib/model/naming";
import type { Origin, Profile, Timetable } from "~/lib/model/profile";
import { type Linked, selectionIn } from "./linked";

/** Where a timetable of a link is: here, with its lessons, or a file of the catalog */
export type Found =
  | { name: string; origin: Origin; lessons: Lesson[] }
  | (Offer & { lessons?: undefined });

/** By its hash: in the profiles, then in the files added for the link, then in the catalog. The first counts. */
export function findingIn(
  profiles: Profile[],
  added: TimetableFile[],
  index: CatalogIndex | null,
): (linked: Linked) => Found | undefined {
  const found = new Map<string, Found>();
  const add = (hash: string, one: Found) => {
    if (!found.has(hash)) found.set(hash, one);
  };
  for (const { name, origin, entries } of profiles.flatMap(
    ({ timetables }) => timetables,
  )) {
    const lessons = entries.map(({ lesson }) => lesson);
    add(hashOf(lessons), { name, origin, lessons });
  }
  for (const { name, lessons } of added)
    add(hashOf(lessons), { name, origin: { kind: "local" }, lessons });
  for (const offer of offersIn(index)) add(offer.file.hash, offer);
  return ({ hash }) => found.get(hash);
}

/**
 * The timetables of a link as a new profile gets them, and what could not be had. `load`: the lessons of a
 * file of the catalog, if it is the one listed. `nameless`: what one is called of whose name nothing is left
 */
export async function imported(
  chosen: { linked: Linked; found: Found | undefined }[],
  load: (file: CatalogFile) => Promise<Lesson[] | undefined>,
  nameless: string,
): Promise<{ timetables: Timetable[]; missing: Linked[] }> {
  const lessons = await Promise.all(
    chosen.map(({ found }) => found && (found.lessons ?? load(found.file))),
  );
  const missing: Linked[] = [];
  const timetables: Timetable[] = [];
  chosen.forEach(({ linked, found }, i) => {
    const here = lessons[i];
    const isOn = here && selectionIn(linked.bits, here.length);
    if (!found || !isOn) return missing.push(linked);
    timetables.push({
      name: repaired(found.name) || nameless,
      origin: found.origin,
      rejected: [],
      entries: inOrder(here.map((lesson) => ({ lesson }))).map(
        ({ lesson }, i) => ({ lesson, isOn: isOn[i] }),
      ),
    });
  });
  const names = allNumbered(timetables.map(({ name }) => name));
  return {
    timetables: timetables.map((one, i) => ({ ...one, name: names[i] })),
    missing,
  };
}
