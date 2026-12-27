import { digest, serialize } from "ohash";

import { type Lesson, storedLesson } from "./lesson";

/** Through JSON: `ohash` would write a field that is `undefined`, and cannot read Solid's proxies. */
const textOf = (lesson: Lesson) =>
  serialize(JSON.parse(JSON.stringify(storedLesson(lesson))));

/** In the order that is hashed and that the bits of a link follow. Equal ones keep theirs. */
export function inOrder<T extends { lesson: Lesson }>(entries: T[]): T[] {
  return entries
    .map((entry) => ({ entry, text: textOf(entry.lesson) }))
    .sort((a, b) => (a.text < b.text ? -1 : a.text > b.text ? 1 : 0))
    .map(({ entry }) => entry);
}

/** Links and catalogs hold the first characters only. */
const short = (hash: string) => hash.slice(0, 8);

/** Half an emoji stops the `ohash` of browsers; the one of Node, with it the catalog, takes this sign for it. */
const digestOf = (text: string) =>
  short(digest(text.replace(/\p{Surrogate}/gu, "\ufffd")));

/** [format] What links, the catalog and `rejected` call a timetable with these lessons */
export const hashOf = (lessons: Lesson[]) =>
  digestOf(`[${lessons.map(textOf).sort().join(",")}]`);

/** [format] What the catalog calls a small file: of its JSON as it came, unknown fields included */
export const hashOfRaw = (json: unknown) => digestOf(serialize(json));

/** `undefined`: `ohash` cannot read it, as with JSON that is nested thousands deep or names a `constructor`. */
export function hashOfFile(json: unknown) {
  try {
    return hashOfRaw(json);
  } catch {
    return undefined;
  }
}
