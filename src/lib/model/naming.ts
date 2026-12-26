import type { Say } from "~/lib/language";
import type texts from "~/lib/texts/model.json";
import {
  bytesOf,
  FORBIDDEN,
  FORBIDDEN_CHARACTERS,
  MOST_BYTES,
  RESERVED,
  sameName,
  wrongWith,
} from "./names";

export type SayModel = Say<typeof texts>;

/** What to say below a field with this name; nothing below an empty one, though it does not do */
export function messageOf(name: string, say: SayModel): string | undefined {
  const problem = wrongWith(name);
  return problem && problem !== "empty"
    ? say(problem, { name, characters: FORBIDDEN_CHARACTERS })
    : undefined;
}

/** From the end on: `/[.\s]+$/` would begin anew at each dot, and a long name would stop the app. */
function withoutEnd(name: string) {
  let end = name.length;
  while (/^[.\s]$/.test(name.charAt(end - 1))) end--;
  return name.slice(0, end);
}

/** As a person sees them: an emoji may be several code points. */
const charactersOf = (text: string) =>
  "Segmenter" in Intl
    ? Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment)
    : [...text];

function cut(name: string, most: number) {
  if (bytesOf(name) <= most) return name;
  let bytes = 0;
  const kept = charactersOf(name).filter(
    (character) => (bytes += bytesOf(character)) <= most,
  );
  return withoutEnd(kept.join(""));
}

/** A name that arrives, made one that could be typed. `""`: nothing of it is left. */
export function repaired(name: string) {
  const allowed = name.normalize("NFC").replace(FORBIDDEN, "-").trim();
  const short = cut(withoutEnd(allowed), MOST_BYTES);
  return cut(short.replace(RESERVED, "$1_"), MOST_BYTES);
}

/** The name itself or, if it is taken, with the first number from 2 on that is free */
export function numbered(name: string, taken: readonly string[]) {
  const isTaken = (name: string) =>
    taken.some((other) => sameName(name, other));
  let free = name;
  for (let number = 2; isTaken(free); number++) {
    const end = ` ${number}`;
    free = cut(name, MOST_BYTES - end.length) + end;
  }
  return free;
}

/** Several, one after the other: none is as another or as one of those taken. */
export function allNumbered(names: string[], taken: readonly string[] = []) {
  const all = [...taken];
  for (const name of names) all.push(numbered(name, all));
  return all.slice(taken.length);
}

/** What a file is called, without its folders and its ending; not repaired yet */
export const nameInFile = (file: string) =>
  file.replace(/^.*\//s, "").replace(/\.(?:timetable|profile|json)$/, "");

let collator: Intl.Collator | undefined;

/** The order of lists. German and English have the same. */
export function byName(a: string, b: string) {
  collator ??= new Intl.Collator("de", { numeric: true, sensitivity: "base" });
  return collator.compare(a, b);
}
