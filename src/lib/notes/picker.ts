import {
  addDays,
  type Day,
  daysBetween,
  isDay,
  isoWeekOf,
  mondayOf,
  weekdayOf,
} from "~/lib/days";
import { readGroup, writtenGroup } from "~/lib/model/groups";
import { COLUMNS, type Lesson, type SingleDate } from "~/lib/model/lesson";
import { spelled } from "~/lib/model/names";
import type { Profile } from "~/lib/model/profile";
import type { Language } from "~/lib/ohmtools/language";
import { clockText, dateWithDay } from "~/lib/time/labels";
import { columnOf } from "~/lib/time/weeks";
import { byTime, type Dates } from "./dates";
import { type Held, heldIn } from "./leads";
import { labelOf, writtenLink } from "./link";
import type { SayNotes } from "./say";

/** A class at one weekday and start: a row of the list. The same one in two timetables is there once. */
export interface Offer {
  label: string;
  held: Held;
  /** By time, none twice */
  dates: SingleDate[];
  /** What a search finds it by, `spelled` */
  words: string;
}

/** `date`: the one that a press picks */
export interface Row extends Offer {
  date: SingleDate;
  /** The search names a day or a week: then each date has a row. */
  isExact: boolean;
}

export interface Found {
  rows: Row[];
  day?: Day;
  /** Of the year */
  week?: number;
}

/** A date of a class as the link to it: what is picked is a set of them. */
export const pickOf = (label: string, { day, start }: SingleDate) =>
  writtenLink({ days: [day], time: clockText(start), label });

const uniqueByTime = (dates: SingleDate[]) => [
  ...new Map(
    dates.toSorted(byTime).map((date) => [`${date.day} ${date.start}`, date]),
  ).values(),
];

/**
 * The classes of a profile that are on and have a date, by weekday, start and name.
 * `namesOf`: what else they are called in the language of the app
 */
export function offersOf(
  profile: Profile,
  dates: Dates,
  namesOf: (lesson: Lesson) => string[],
): Offer[] {
  const found = new Map<string, Offer & { place: number }>();
  /** What is one class to a link has one label: as the first of them is written. */
  const labels = new Map<string, string>();
  for (const held of heldIn(profile)) {
    if (!held.isOn) continue;
    const { lesson } = held;
    const written = labelOf(lesson);
    const label = labels.get(spelled(written)) ?? written;
    labels.set(spelled(written), label);
    const names = [
      lesson.name,
      ...lesson.kinds,
      lesson.group ? writtenGroup(lesson.group) : "",
      ...namesOf(lesson),
    ];
    for (const date of dates.of(lesson)) {
      const place = COLUMNS.indexOf(columnOf(date.day)) * 1440 + date.start;
      const key = `${place} ${label}`;
      const words = spelled([...names, date.room, date.lecturer].join(" "));
      const offer = found.get(key) ?? {
        label,
        held,
        dates: [],
        words: "",
        place,
      };
      offer.dates.push(date);
      if (!offer.words.includes(words)) offer.words += ` ${words}`;
      found.set(key, offer);
    }
  }
  return [...found.values()]
    .sort(
      (a, b) =>
        a.place - b.place ||
        a.held.lesson.name.localeCompare(b.held.lesson.name),
    )
    .map(({ place: _, ...offer }) => ({
      ...offer,
      dates: uniqueByTime(offer.dates),
    }));
}

// In both languages, whichever the app speaks. A `Map`, for "constructor" is a word like any other.
const WEEKDAYS = new Map(
  [
    ["mo", "montag", "mon", "monday"],
    ["di", "dienstag", "tue", "tuesday"],
    ["mi", "mittwoch", "wed", "wednesday"],
    ["do", "donnerstag", "thu", "thursday"],
    ["fr", "freitag", "fri", "friday"],
    ["sa", "samstag", "sat", "saturday"],
    ["so", "sonntag", "sun", "sunday"],
  ].flatMap((names, i) => names.map((name) => [name, i + 1] as const)),
);
const FROM_TODAY = new Map([
  ["heute", 0],
  ["today", 0],
  ["morgen", 1],
  ["tomorrow", 1],
]);

const nearest = (days: Day[], today: Day): Day | undefined =>
  days.toSorted(
    (a, b) => Math.abs(daysBetween(today, a)) - Math.abs(daysBetween(today, b)),
  )[0];

const DAYS = [
  /^(?<day>\d?\d)\.(?<month>\d?\d)(\.(?<year>\d{4})?)?$/,
  /^(?<month>\d?\d)\/(?<day>\d?\d)(\/(?<year>\d{4}))?$/,
  /^(?<year>\d{4})-(?<month>\d\d)-(?<day>\d\d)$/,
];

/** "5.11.", "5.11", "05.11.2026", "11/5", "11/5/2026", "2026-11-05": without a year the nearest such day */
function dayIn(word: string, today: Day): Day | undefined {
  const parts = DAYS.map((form) => form.exec(word)).find(Boolean)?.groups;
  if (!parts) return;
  const { day, month, year } = parts;
  const thisYear = Number(today.slice(0, 4));
  const years = year ? [year] : [thisYear - 1, thisYear, thisYear + 1];
  return nearest(
    years
      .map(
        (year) => `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`,
      )
      .filter(isDay),
    today,
  );
}

/** The Monday of a week like "kw45", within half a year */
function mondayIn(word: string, today: Day): Day | undefined {
  const week = Number(/^[kc]w(\d?\d)$/.exec(word)?.[1]);
  const mondays = Array.from({ length: 53 }, (_, i) =>
    addDays(mondayOf(today), (i - 26) * 7),
  );
  return week
    ? nearest(
        mondays.filter((monday) => isoWeekOf(monday) === week),
        today,
      )
    : undefined;
}

function wantedIn(query: string, offers: Offer[], today: Day) {
  const words: string[] = [];
  let day: Day | undefined;
  let monday: Day | undefined;
  let weekday: number | undefined;
  const isGroup = (word: string) =>
    !!readGroup(word) &&
    offers.some(
      ({ held: { lesson } }) =>
        lesson.group && writtenGroup(lesson.group) === word,
    );
  for (const word of spelled(query)
    .replaceAll(",", " ")
    .replace(/(?<!\S)([kc]w)\s+(?=\d?\d(?!\S))/g, "$1")
    .split(/\s+/)) {
    const ahead = FROM_TODAY.get(word);
    const found =
      ahead === undefined
        ? isGroup(word)
          ? undefined
          : dayIn(word, today)
        : addDays(today, ahead);
    const week = mondayIn(word, today);
    const isoDay = WEEKDAYS.get(word.replace(/\.$/, ""));
    if (found) day = found;
    else if (week) monday = week;
    else if (isoDay) weekday = isoDay;
    else words.push(word);
  }
  return { words, day, monday: day ? undefined : monday, weekday };
}

export function search(offers: Offer[], query: string, today: Day): Found {
  const { words, day, monday, weekday } = wantedIn(query, offers, today);
  const fitting = offers.filter((offer) =>
    words.every((word) => offer.words.includes(word)),
  );
  const isWanted = (date: SingleDate) =>
    day
      ? date.day === day
      : (!weekday || weekdayOf(date.day) === weekday) &&
        (!monday || mondayOf(date.day) === monday);
  const isExact = !!(day ?? monday);
  return {
    day,
    week: monday ? isoWeekOf(monday) : undefined,
    rows: fitting.flatMap((offer): Row[] => {
      const dates = offer.dates.filter(isWanted);
      if (isExact)
        return dates.map((date) => ({ ...offer, date, isExact: true }));
      const date = nextOf(dates, today);
      return date ? [{ ...offer, date, isExact: false }] : [];
    }),
  };
}

/** Today's included, else the last */
export const nextOf = (dates: SingleDate[], today: Day) =>
  dates.find(({ day }) => day >= today) ?? dates.at(-1);

/** What stands above the rows */
export function captionOf(
  { rows, day, week }: Found,
  offers: Offer[],
  { notes, time }: SayNotes,
) {
  const count = rows.length;
  if (!offers.length) return notes("noClasses");
  if (!count) return notes("noClassFound");
  if (day)
    return notes("classesOnDay", { count, date: dateWithDay(day, time) });
  return week
    ? notes("classesInWeek", { count, week })
    : notes("pressPicksNext");
}

/** All dates of a class, whatever their weekday and start */
export const datesOf = (offers: Offer[], label: string) =>
  uniqueByTime(
    offers.flatMap((offer) => (offer.label === label ? offer.dates : [])),
  );

/** "Okt" of "2026-10" */
export const monthText = (month: string, language: Language) =>
  new Intl.DateTimeFormat(language, {
    month: "short",
    timeZone: "UTC",
  }).format(new Date(month));

/** "2026-10" and its dates */
export function byMonth(dates: SingleDate[]): [string, SingleDate[]][] {
  const months = new Map<string, SingleDate[]>();
  for (const date of dates) {
    const month = date.day.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), date]);
  }
  return [...months];
}

/** One link that names these dates and no other of the class, or one for each start */
function linksTo(label: string, picked: SingleDate[], all: SingleDate[]) {
  const link = (dates: SingleDate[], hasTime: boolean) =>
    writtenLink({
      days: [...new Set(dates.map(({ day }) => day))],
      time: hasTime ? clockText(dates[0].start) : undefined,
      label,
    });
  const starts = [...new Set(picked.map(({ start }) => start))];
  if (picked.length > 1 && picked.length === all.length)
    return [writtenLink({ days: [], label })];
  if (starts.length === 1) return [link(picked, true)];
  const days = new Set(picked.map(({ day }) => day));
  return all.filter(({ day }) => days.has(day)).length === picked.length
    ? [link(picked, false)]
    : starts
        .sort((a, b) => a - b)
        .map((start) =>
          link(
            picked.filter((date) => date.start === start),
            true,
          ),
        );
}

/** [format] What is written for the picks, in the order of the list */
export function linksFor(offers: Offer[], picks: ReadonlySet<string>) {
  const labels = [...new Set(offers.map(({ label }) => label))];
  return labels
    .flatMap((label) => {
      const all = datesOf(offers, label);
      const picked = all.filter((date) => picks.has(pickOf(label, date)));
      return picked.length ? linksTo(label, picked, all) : [];
    })
    .join(" ");
}
