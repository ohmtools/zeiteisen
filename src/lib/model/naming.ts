import type { Say } from "~/lib/language";
import type texts from "~/lib/texts/model.json";
import {
  bytesOf,
  composed,
  FORBIDDEN,
  FORBIDDEN_CHARACTERS,
  MOST_BYTES,
  RESERVED,
  spelled,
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
  const allowed = composed(name).replace(FORBIDDEN, "-").trim();
  const short = cut(withoutEnd(allowed), MOST_BYTES);
  return cut(short.replace(RESERVED, "$1_"), MOST_BYTES);
}

/** Several, one after the other: none is as another or as one of those taken. */
export function allNumbered(names: string[], taken: readonly string[] = []) {
  const all = new Set(taken.map(spelled));
  /** Where the next one of the same name begins: all numbers before are taken. */
  const numbers = new Map<string, number>();
  return names.map((name) => {
    let free = name;
    let number = numbers.get(name) ?? 2;
    for (; all.has(spelled(free)); number++) {
      const end = ` ${number}`;
      free = cut(name, MOST_BYTES - end.length) + end;
    }
    numbers.set(name, number);
    all.add(spelled(free));
    return free;
  });
}

/** The name itself or, if it is taken, with the first number from 2 on that is free */
export const numbered = (name: string, taken: readonly string[]) =>
  allNumbered([name], taken)[0];

/** What a file is called, without its folders and its ending; not repaired yet */
export const nameInFile = (file: string) =>
  file.replace(/^.*\//s, "").replace(/\.(?:timetable|profile|json)$/, "");

let collator: Intl.Collator | undefined;

/** The order of lists. German and English have the same. */
export function byName(a: string, b: string) {
  collator ??= new Intl.Collator("de", { numeric: true, sensitivity: "base" });
  return collator.compare(a, b);
}
