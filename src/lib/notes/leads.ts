import type { Day } from "~/lib/days";
import { writtenGroup } from "~/lib/model/groups";
import { COLUMNS, type Lesson, type SingleDate } from "~/lib/model/lesson";
import { spelled as spelledName } from "~/lib/model/names";
import type { Entry, Profile } from "~/lib/model/profile";
import { clockText } from "~/lib/time/labels";
import { columnOf } from "~/lib/time/weeks";
import { byTime } from "~/lib/time/when";
import type { Dates, LecturePeriod } from "./dates";
import {
  type ClassLink,
  type Label,
  labelOf,
  spelled,
  writtenLink,
} from "./link";
import {
  isEveryDate,
  isOneDate,
  isOutside,
  labelFor,
  namesDate,
} from "./means";

/** A class where it stands in a profile */
export interface Held extends Entry {
  timetable: string;
  /** In the timetable's list */
  place: number;
}

/** What can take the place of a link that leads nowhere */
interface Instead {
  link: string;
  /** What the button says of it */
  detail: string;
}

/** Where a link leads: `date` is the one it names, or of all it names the next, else the last. */
export type Lead =
  | { kind: "found"; held: Held; date: SingleDate; label: Label }
  | { kind: "off"; held: Held; date: SingleDate }
  | { kind: "elsewhere"; profile: string; held: Held; date: SingleDate }
  /** Nothing is known of its days, as after a change of the semester: it need not be deleted. */
  | { kind: "outside"; period: LecturePeriod }
  | {
      kind: "gone";
      /** At another time that day, not held that day, no date that fits, no such class */
      why: "moved" | "goneThatDay" | "noDateFits" | "noClass";
      /** Its time that day now, if it `moved` */
      time?: string;
      instead: Instead[];
    };

export const heldIn = ({ timetables }: Profile): Held[] =>
  timetables.flatMap(({ name, entries }) =>
    entries.map((entry, place) => ({ ...entry, timetable: name, place })),
  );

type Named = Map<string, { held: Held; at: number }[]>;
const NAMED = new WeakMap<Profile, Named>();

function byName(profile: Profile) {
  let known = NAMED.get(profile);
  if (!known) {
    const all = heldIn(profile).map((held, at) => ({ held, at }));
    known = Map.groupBy(all, ({ held }) => spelled(held.lesson.name));
    NAMED.set(profile, known);
  }
  return known;
}

/** Those of a profile with the name that the link says, in their order: notes may hold hundreds of links. */
export function heldNamed({ readings }: ClassLink, profile: Profile): Held[] {
  const names = new Set(readings.map(({ name }) => spelled(name)));
  return [...names]
    .flatMap((name) => byName(profile).get(name) ?? [])
    .sort((a, b) => a.at - b.at)
    .map(({ held }) => held);
}

/** The dates of this class that the link names, whatever its label says */
export function datesNamed(link: ClassLink, lesson: Lesson, dates: Dates) {
  const { days, since, until } = link;
  const isOpen = isEveryDate(link) || since || until;
  return [
    ...(isOpen ? dates.of(lesson) : []),
    ...days.flatMap((day) => dates.on(lesson, day)),
  ].filter((date) => namesDate(link, date));
}

export const leadsTo = (link: ClassLink, lesson: Lesson, dates: Dates) =>
  !!labelFor(link, lesson) && datesNamed(link, lesson, dates).length > 0;

function nextAmong(link: ClassLink, classes: Held[], dates: Dates, today: Day) {
  const found = classes
    .filter(({ lesson }) => labelFor(link, lesson))
    .flatMap((held) =>
      datesNamed(link, held.lesson, dates).map((date) => ({ held, date })),
    )
    .sort((a, b) => byTime(a.date, b.date));
  return found.find(({ date }) => date.day >= today) ?? found.at(-1);
}

/** For the order of the week: its column, listed dates by the first one, then the start */
function placeInWeek({ when }: Lesson) {
  if (when.rhythm !== "I")
    return COLUMNS.indexOf(when.column) * 1440 + when.start;
  const [{ day, start }] = when.dates;
  return COLUMNS.indexOf(columnOf(day)) * 1440 + start;
}

const eachOnce = (all: Instead[]) => [
  ...new Map(all.map((one) => [spelledName(one.link), one])).values(),
];

/** The same class first, then all others with its name that day */
function onThatDay(link: ClassLink, classes: Held[], dates: Dates) {
  const [day] = link.days;
  return classes
    .flatMap(({ lesson }) =>
      dates.on(lesson, day).map(({ start }) => ({
        lesson,
        start,
        isSame: !!labelFor(link, lesson),
      })),
    )
    .sort((a, b) => Number(b.isSame) - Number(a.isSame) || a.start - b.start)
    .map(({ lesson, start, isSame }) => {
      const time = clockText(start);
      const { kinds, group } = lesson;
      return {
        isSame,
        time,
        link: writtenLink({ days: [day], time, label: labelOf(lesson) }),
        detail: [kinds.join(", "), group && writtenGroup(group), time]
          .filter(Boolean)
          .join(" "),
      };
    });
}

/** The same days for each other class of the name; with the time of the link, or else with its own */
function onThoseDays(link: ClassLink, classes: Held[], dates: Dates) {
  const byLabel = Map.groupBy(
    classes.toSorted((a, b) => placeInWeek(a.lesson) - placeInWeek(b.lesson)),
    ({ lesson }) => spelledName(labelOf(lesson)),
  );
  const written = (
    named: ClassLink,
    timeOf: (starts: Set<string>) => string | undefined,
  ) =>
    [...byLabel.values()].flatMap((same): Instead[] => {
      const label = labelOf(same[0].lesson);
      const found = same.flatMap(({ lesson }) =>
        datesNamed(named, lesson, dates),
      );
      if (!found.length) return [];
      const time = timeOf(new Set(found.map(({ start }) => clockText(start))));
      return [
        {
          link: writtenLink({ ...link, time, label }),
          detail: [label, time].filter(Boolean).join(" "),
        },
      ];
    });
  const atItsTime = written(link, () => link.time);
  return atItsTime.length
    ? atItsTime
    : written({ ...link, time: undefined }, (starts) =>
        starts.size === 1 ? [...starts][0] : undefined,
      );
}

/** `open`, `all`: the classes of its name in the profile that is open, and in all */
function gone(
  link: ClassLink,
  open: Held[],
  all: Held[],
  dates: Dates,
): Extract<Lead, { kind: "gone" }> {
  const sameName = open.filter(({ isOn }) => isOn);
  if (isOneDate(link)) {
    const instead = onThatDay(link, sameName, dates);
    const [first] = instead;
    return {
      kind: "gone",
      ...(first?.isSame
        ? { why: "moved", time: first.time }
        : { why: "goneThatDay" }),
      instead: eachOnce(instead.map(({ link, detail }) => ({ link, detail }))),
    };
  }
  return {
    kind: "gone",
    why: all.some(({ lesson }) => labelFor(link, lesson))
      ? "noDateFits"
      : "noClass",
    instead: onThoseDays(link, sameName, dates),
  };
}

/** `shown`: the profile that is open */
export function leadOf(
  link: ClassLink,
  shown: Profile,
  profiles: Profile[],
  dates: Dates,
  today: Day,
): Lead {
  const find = (classes: Held[], isOn: boolean) =>
    nextAmong(
      link,
      classes.filter((held) => held.isOn === isOn),
      dates,
      today,
    );
  const open = heldNamed(link, shown);
  const found = find(open, true);
  if (found)
    return {
      kind: "found",
      ...found,
      label: labelFor(link, found.held.lesson)!,
    };
  const off = find(open, false);
  if (off) return { kind: "off", ...off };

  const others = profiles
    .filter(({ name }) => name !== shown.name)
    .map((profile) => ({
      profile: profile.name,
      classes: heldNamed(link, profile),
    }));
  for (const isOn of [true, false])
    for (const { profile, classes } of others) {
      const found = find(classes, isOn);
      if (found) return { kind: "elsewhere", profile, ...found };
    }
  const lost = gone(
    link,
    open,
    [...open, ...others.flatMap(({ classes }) => classes)],
    dates,
  );
  const { period } = dates;
  return period && !lost.instead.length && isOutside(link, period)
    ? { kind: "outside", period }
    : lost;
}
