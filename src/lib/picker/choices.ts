import { type Offer, offersIn } from "~/lib/catalog/entries";
import type { CatalogIndex } from "~/lib/model/catalog";
import { hashOf } from "~/lib/model/hash";
import type { Lesson } from "~/lib/model/lesson";
import { spelled } from "~/lib/model/names";
import { allNumbered, byName, repaired } from "~/lib/model/naming";
import type { Profile, Timetable } from "~/lib/model/profile";

/** Added in the dialog itself: an empty one or an uploaded file */
export type Added = { id: string; name: string } & (
  { kind: "empty" } | { kind: "file"; lessons: Lesson[] }
);

/** A timetable that can be picked, one for each place it comes from */
export type Choice = {
  id: string;
  name: string;
  /** Of its content. `null`: it is empty, and empty ones are never the same. */
  hash: string | null;
} & (
  | { kind: "empty" }
  | { kind: "file"; lessons: Lesson[] }
  | { kind: "catalog"; offer: Offer; folder: string }
  | { kind: "profile"; profile: string; timetable: Timetable }
);

const EMPTY = hashOf([]);
const filled = (hash: string) => (hash === EMPTY ? null : hash);

export const contentOf = ({ entries }: Timetable) =>
  filled(hashOf(entries.map(({ lesson }) => lesson)));

const addedHere = (added: Added): Choice =>
  added.kind === "file"
    ? { ...added, hash: filled(hashOf(added.lessons)) }
    : { ...added, hash: null };

function ofCatalog(offer: Offer): Extract<Choice, { kind: "catalog" }> {
  const { path } = offer.origin;
  return {
    kind: "catalog",
    id: `catalog ${path}`,
    name: offer.name,
    hash: filled(offer.file.hash),
    offer,
    folder: path.slice(0, Math.max(0, path.lastIndexOf("/"))),
  };
}

const ofProfile = ({ name, timetables }: Profile) =>
  timetables.map((timetable) => ({
    kind: "profile" as const,
    id: `profile ${JSON.stringify([name, timetable.name])}`,
    name: timetable.name,
    hash: contentOf(timetable),
    profile: name,
    timetable,
  }));

/** In the order in which they are listed. `profiles`: without the one they are for */
export const choicesOf = (from: {
  added: Added[];
  index: CatalogIndex | null;
  profiles: Profile[];
}): Choice[] => [
  ...from.added.filter(({ kind }) => kind === "empty").map(addedHere),
  ...from.added.filter(({ kind }) => kind === "file").map(addedHere),
  ...offersIn(from.index)
    .map(ofCatalog)
    // Folders that differ in case alone are two sections, too.
    .sort(
      (a, b) =>
        byName(a.folder, b.folder) ||
        a.folder.localeCompare(b.folder) ||
        byName(a.name, b.name),
    ),
  ...from.profiles
    .flatMap(ofProfile)
    .sort((a, b) => byName(a.name, b.name) || byName(a.profile, b.profile)),
];

/** By name alone. What was added in the dialog stays in sight. */
export function found(choices: Choice[], search: string) {
  const wanted = spelled(search.trim());
  return choices.filter(
    ({ kind, name }) =>
      kind === "empty" || kind === "file" || spelled(name).includes(wanted),
  );
}

export interface Picking {
  choices: Choice[];
  /** The contents that the profile holds */
  held: (string | null)[];
  /** The ids of what is picked, the first one first */
  picked: string[];
}

export const isHeld = ({ hash }: Choice, { held }: Picking) =>
  hash !== null && held.includes(hash);

/** Those that are picked and still there. Of two that hold the same by now, the first. */
export function pickedOf(picking: Picking) {
  const hashes = new Set<string>();
  return picking.picked.flatMap((id) => {
    const choice = picking.choices.find((one) => one.id === id);
    if (!choice || isHeld(choice, picking)) return [];
    const { hash } = choice;
    if (hash === null) return [choice];
    return hashes.size < hashes.add(hash).size ? [choice] : [];
  });
}

/** The same content goes into a profile once. */
export const isBlocked = (choice: Choice, picking: Picking) =>
  isHeld(choice, picking) ||
  (choice.hash !== null &&
    pickedOf(picking).some(
      ({ id, hash }) => id !== choice.id && hash === choice.hash,
    ));

/** The picked ones once this one is, too, if it can be */
export function withPicked(id: string, picking: Picking) {
  const choice = picking.choices.find((one) => one.id === id);
  return !choice || picking.picked.includes(id) || isBlocked(choice, picking)
    ? picking.picked
    : [...picking.picked, id];
}

/** What each of them is called in a profile that has these names already */
export const namesOf = (choices: Choice[], taken: string[], nameless: string) =>
  allNumbered(
    choices.map(({ name }) => repaired(name) || nameless),
    taken,
  );
