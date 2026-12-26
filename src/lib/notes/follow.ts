import { type Lesson, sameLesson } from "~/lib/model/lesson";
import type { Entry, Profile } from "~/lib/model/profile";
import { clockText } from "~/lib/time/labels";
import type { Dates } from "./dates";
import { datesNamed, leadsTo } from "./leads";
import {
  type ClassLink,
  labelOf,
  readLink,
  spelled,
  writtenLink,
} from "./link";
import { labelFor } from "./means";
import { type ClassPiece, linesOf } from "./read";

export interface Change {
  before: Profile[];
  after: Profile[];
  /** The profile whose class was edited or whose timetable was updated; without one nothing is followed. */
  editedIn?: string;
}

export interface Followed {
  text: string;
  /** Links that are written anew */
  moved: number;
  /** Links that led somewhere before and lead nowhere now */
  lost: number;
}

interface Became {
  old: Entry;
  now: Lesson;
  /** All others of the profile */
  others: Entry[];
}

/** The entries of `some` that `all` does not have, or has less often */
function without(some: Entry[], all: Entry[]) {
  const rest = [...all];
  return some.filter(({ lesson }) => {
    const at = rest.findIndex((other) => sameLesson(other.lesson, lesson));
    if (at >= 0) rest.splice(at, 1);
    return at < 0;
  });
}

/** Which class became which: clear where one is gone from a timetable and one is new there. */
function changesIn({ before, after, editedIn }: Change): Became[] {
  const find = (profiles: Profile[]) =>
    profiles.find(({ name }) => name === editedIn)?.timetables ?? [];
  const afterwards = find(after);
  return find(before).flatMap(({ name, entries }) => {
    const now = afterwards.find((timetable) => timetable.name === name);
    if (!now) return [];
    const gone = without(entries, now.entries);
    const added = without(now.entries, entries);
    if (gone.length !== 1 || added.length !== 1) return [];
    const others = afterwards
      .flatMap((timetable) => timetable.entries)
      .filter((entry) => entry !== added[0]);
    return [{ old: gone[0], now: added[0].lesson, others }];
  });
}

/** The one time at which the class is held on all days of the link, else the old one */
function timeAfter(link: ClassLink, lesson: Lesson, dates: Dates) {
  const { days, since, until, time } = link;
  if (!time || !days.length || since || until) return time;
  if (datesNamed(link, lesson, dates).length) return time;
  const [first, ...rest] = days.map((day) =>
    dates.on(lesson, day).map(({ start }) => clockText(start)),
  );
  const held = new Set(
    first.filter((start) => rest.every((starts) => starts.includes(start))),
  );
  return held.size === 1 ? [...held][0] : time;
}

/** The label in the shape it had, or in full where that would not mean the class */
function labelAfter(link: ClassLink, old: Lesson, now: Lesson) {
  if (labelFor(link, now)) return link.label;
  const { kinds, group } = labelFor(link, old)!;
  const label = labelOf({
    name: now.name,
    kinds: kinds.length ? now.kinds : [],
    group: group && now.group,
  });
  const read = readLink(writtenLink({ ...link, label }).slice(2, -1));
  return read && labelFor(read, now) ? label : labelOf(now);
}

/** As it is written afterwards, `undefined` if it stays */
function linkAfter(link: ClassLink, changes: Became[], dates: Dates) {
  const change = changes.find(({ old }) => leadsTo(link, old.lesson, dates));
  if (!change) return;
  const { old, now, others } = change;
  // Another one that is off does not take the place of one that was on.
  if (
    others.some(
      ({ lesson, isOn }) => (isOn || !old.isOn) && leadsTo(link, lesson, dates),
    )
  )
    return;
  const label = labelAfter(link, old.lesson, now);
  const time = timeAfter(link, now, dates);
  return label === link.label && time === link.time
    ? undefined
    : writtenLink({ ...link, label, time });
}

/** Whether a link leads anywhere, on or off */
function leadingIn(profiles: Profile[], dates: Dates) {
  const byName = new Map<string, Lesson[]>();
  for (const { timetables } of profiles)
    for (const { entries } of timetables)
      for (const { lesson } of entries) {
        const name = spelled(lesson.name);
        byName.set(name, [...(byName.get(name) ?? []), lesson]);
      }
  return (link: ClassLink) =>
    link.readings.some(({ name }) =>
      byName.get(spelled(name))?.some((lesson) => leadsTo(link, lesson, dates)),
    );
}

/** Links go along with a class that changed, and those that lead nowhere now are counted. */
export function follow(text: string, change: Change, dates: Dates): Followed {
  const changes = changesIn(change);
  const didLead = leadingIn(change.before, dates);
  const leads = leadingIn(change.after, dates);
  let moved = 0;
  let lost = 0;
  const after = ({ link }: ClassPiece, written: string) => {
    const next = linkAfter(link, changes, dates);
    if (next !== undefined) moved++;
    const now = next === undefined ? link : readLink(next.slice(2, -1))!;
    if (didLead(link) && !leads(now)) lost++;
    return next ?? written;
  };
  const lines = linesOf(text).map(({ text, pieces }) => {
    let read = 0;
    let line = "";
    for (const piece of pieces)
      if (piece.kind === "class") {
        const { from, to } = piece;
        line += text.slice(read, from) + after(piece, text.slice(from, to));
        read = to;
      }
    return line + text.slice(read);
  });
  return { text: lines.join("\n"), moved, lost };
}
