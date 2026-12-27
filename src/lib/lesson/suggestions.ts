import { writtenGroup } from "~/lib/model/groups";
import type { Lesson } from "~/lib/model/lesson";
import { composed, spelled } from "~/lib/model/names";
import type { Timetable } from "~/lib/model/profile";
import {
  inOneLine,
  type LessonForm,
  slotsOf,
  type Times,
  timesOf,
} from "./form";

/** The university's */
const USUAL: Times[] = [
  { start: "08:00", end: "09:30" },
  { start: "09:45", end: "11:15" },
  { start: "11:30", end: "13:00" },
  { start: "14:00", end: "15:30" },
  { start: "15:45", end: "17:15" },
  { start: "17:30", end: "19:00" },
];
const MOST_OTHERS = 8;
const LEAST_USES = 3;

export const writtenTimes = ({ start, end }: Times) => `${start}-${end}`;

/** By `composed`: how often each is used, and the text as it first came */
function counted(texts: string[]) {
  const counts = new Map<string, { text: string; uses: number }>();
  for (const text of texts) {
    const key = composed(text);
    const uses = (counts.get(key)?.uses ?? 0) + 1;
    counts.set(key, { text: counts.get(key)?.text ?? text, uses });
  }
  counts.delete("");
  return counts;
}

export const lessonsIn = (timetables: Timetable[]): Lesson[] =>
  timetables.flatMap(({ entries }) => entries.map(({ lesson }) => lesson));

/** The usual times, and the most used others, by the clock */
export function usualTimes(lessons: Lesson[]): Times[] {
  const usual = new Set(USUAL.map(writtenTimes));
  const others = [
    ...counted(
      lessons.flatMap(slotsOf).map(timesOf).map(writtenTimes),
    ).values(),
  ]
    .filter(({ text, uses }) => uses >= LEAST_USES && !usual.has(text))
    .sort((a, b) => b.uses - a.uses || (a.text < b.text ? -1 : 1))
    .slice(0, MOST_OTHERS)
    .map(({ text }) => text);
  return [...usual, ...others].sort().map((times) => {
    const [start, end] = times.split("-");
    return { start, end };
  });
}

/**
 * The end after a new start: the usual one, unless the end was typed. `before` is what both fields held as
 * the start got the focus. `undefined`: it stays.
 */
export function endAfter(start: string, before: Times, usual: Times[]) {
  const endOf = (start: string) =>
    usual.find((times) => times.start === start)?.end;
  const isTyped = before.end !== "" && before.end !== endOf(before.start);
  return isTyped ? undefined : endOf(start);
}

const OFFERS = {
  name: ({ name }: Lesson) => [name],
  group: ({ group }: Lesson) => (group ? [writtenGroup(group)] : []),
  room: (lesson: Lesson) => slotsOf(lesson).map(({ room }) => room),
  lecturer: (lesson: Lesson) => slotsOf(lesson).map(({ lecturer }) => lecturer),
};
export type Offered = keyof typeof OFFERS;

/** As a field holds it, without a file's stray spaces */
const shown = (text: string) => inOneLine(text).trim();

/** What a field offers: first what this subject uses, then the most used, then by name */
export function offersFor(
  field: Offered,
  lessons: Lesson[],
  form: Pick<LessonForm, "name" | "kinds">,
  language: string,
): string[] {
  const name = composed(shown(form.name));
  const own = lessons.filter(
    (lesson) =>
      composed(shown(lesson.name)) === name &&
      (field !== "group" || lesson.kinds.join() === form.kinds.join()),
  );
  const textsOf = (lessons: Lesson[]) =>
    counted(lessons.flatMap(OFFERS[field]).map(shown));
  const [ofSubject, uses] = [textsOf(own), textsOf(lessons)];
  const { compare } = new Intl.Collator(language);
  return [...uses]
    .sort(
      ([a, ofA], [b, ofB]) =>
        Number(ofSubject.has(b)) - Number(ofSubject.has(a)) ||
        ofB.uses - ofA.uses ||
        compare(a, b),
    )
    .map(([, { text }]) => text);
}

/** The codes of a degree program that are not among the names, however they are written */
export function otherCodes(codes: string[], names: string[], language: string) {
  const known = new Set(names.map(spelled));
  // A code twice: the last counts, as `moduleOf` finds it.
  const once = new Map(codes.map((code) => [spelled(code), code]));
  return [...once.values()]
    .filter((code) => !known.has(spelled(code)))
    .sort(new Intl.Collator(language).compare);
}
