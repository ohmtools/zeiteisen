import { sameLesson } from "~/lib/model/lesson";
import type { Entry } from "~/lib/model/profile";
import { groupKey } from "./keys";

/**
 * `isRemembered`: it was on when a press put off its group, of which only a part was on. The next press brings
 * that part back. Lasts as long as the page: it is no part of what is stored.
 */
export interface Kept extends Entry {
  isRemembered?: boolean;
}

const isRemembered = (entry: Kept) => entry.isRemembered === true;

const plain = ({ lesson, isOn }: Entry): Entry => ({ lesson, isOn });

/** For a copy, which is chosen anew */
export const withoutMemory = (entries: Kept[]): Entry[] => entries.map(plain);

/** Nothing is remembered of a group once a class of it is on, whoever switched it on. */
export function forgetting(entries: Kept[]): Kept[] {
  if (!entries.some(isRemembered)) return entries;
  const on = new Set(
    entries.flatMap(({ lesson, isOn }) => (isOn ? [groupKey(lesson)] : [])),
  );
  return entries.map((entry) =>
    on.has(groupKey(entry.lesson)) ? plain(entry) : entry,
  );
}

/** What was read anew, with what is remembered of it. Of equal classes the order counts. */
export function remembering(entries: Entry[], before: Kept[]): Kept[] {
  if (!before.some(isRemembered)) return entries;
  const left = [...before];
  const remembered = entries.map((entry) => {
    const at = left.findIndex(({ lesson }) => sameLesson(lesson, entry.lesson));
    const [former] = at < 0 ? [] : left.splice(at, 1);
    return former && isRemembered(former)
      ? { ...entry, isRemembered: true }
      : entry;
  });
  return forgetting(remembered);
}
