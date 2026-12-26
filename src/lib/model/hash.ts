import { hash, serialize } from "ohash";

import { type Lesson, storedLesson } from "./lesson";
import type { Entry } from "./profile";

/** Links and catalogs hold the first 8 characters. */
const short = (value: unknown) => hash(value).slice(0, 8);

/** `ohash` would write a field that is `undefined`, and cannot read Solid's proxies. */
const plain = (lesson: Lesson): unknown =>
  JSON.parse(JSON.stringify(storedLesson(lesson)));

/** In the order that is hashed and that the bits of a link follow. Equal ones keep theirs. */
export function inOrder(entries: Entry[]): Entry[] {
  const texts = new Map(
    entries.map((entry) => [entry, serialize(plain(entry.lesson))]),
  );
  return entries.toSorted((a, b) => {
    const [textA, textB] = [texts.get(a)!, texts.get(b)!];
    return textA < textB ? -1 : textA > textB ? 1 : 0;
  });
}

/** [format] What links, the catalog and `rejected` call a timetable with these lessons */
export function hashOf(lessons: Lesson[]) {
  const entries = lessons.map((lesson) => ({ lesson, isOn: true }));
  return short(inOrder(entries).map(({ lesson }) => plain(lesson)));
}

/** [format] What the catalog calls a small file: of its JSON as it came, unknown fields included */
export const hashOfRaw = short;
