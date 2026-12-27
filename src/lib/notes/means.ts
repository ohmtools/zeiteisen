import type { Day } from "~/lib/days";
import { writtenGroup } from "~/lib/model/groups";
import type { Lesson } from "~/lib/model/lesson";
import { clockText } from "~/lib/time/labels";
import type { LecturePeriod } from "./dates";
import { type ClassLink, type Label, spelled } from "./link";

// [format] Which class and which of its dates a link means

export const isOneDate = ({ days, since, until, time }: ClassLink) =>
  days.length === 1 && !!time && !since && !until;

export const isEveryDate = ({ days, since, until }: ClassLink) =>
  !days.length && !since && !until;

/** Whether all days it names lie before or after the lecture period */
export function isOutside(
  link: ClassLink,
  { lectureStart, lectureEnd }: LecturePeriod,
) {
  if (isEveryDate(link)) return false;
  const { days, since, until } = link;
  const isBefore = !!until && until < lectureStart;
  const isAfter = !!since && since > lectureEnd;
  const isSpan = since && until && since <= until;
  return (
    days.every((day) => day < lectureStart || day > lectureEnd) &&
    (isSpan ? isBefore || isAfter : (!until || isBefore) && (!since || isAfter))
  );
}

const sameGroup = (a: Lesson["group"], b: Lesson["group"]) =>
  (a && writtenGroup(a)) === (b && writtenGroup(b));

/** What the label is read as for this class; a link to one date has to say all of its kinds and its group. */
export const labelFor = (
  link: ClassLink,
  { name, kinds, group }: Label,
): Label | undefined =>
  link.readings.find(
    (label) =>
      spelled(label.name) === spelled(name) &&
      label.kinds.every((kind) => kinds.includes(kind)) &&
      (isOneDate(link)
        ? kinds.every((kind) => label.kinds.includes(kind)) &&
          sameGroup(label.group, group)
        : !label.group || sameGroup(label.group, group)),
  );

/** Whether a class at this time on this day is one of its dates */
export function namesDate(
  link: ClassLink,
  { day, start }: { day: Day; start: number },
) {
  if (isEveryDate(link)) return true;
  const { days, since, until, time } = link;
  const clock = clockText(start);
  if (days.includes(day)) return !time || time === clock;
  // The time counts on the first and the last day of a span alone.
  const isAfter =
    !!since && (day > since || (day === since && (!time || clock >= time)));
  const isBefore =
    !!until && (day < until || (day === until && (!time || clock <= time)));
  return since && until && since <= until
    ? isAfter && isBefore
    : isAfter || isBefore;
}

/** Whether it names this date of a class by its day */
export const namesDayOf = (
  link: ClassLink,
  lesson: Lesson,
  { day, start }: { day: Day; start: number },
) =>
  link.days.includes(day) &&
  (!link.time || link.time === clockText(start)) &&
  !!labelFor(link, lesson);

/** Once its last day is over; every date and an open end never are. */
export function isPast({ days, since, until }: ClassLink, today: Day) {
  if (since && (!until || until < since)) return false;
  const last = [...days, until ?? ""].sort().at(-1)!;
  return last !== "" && last < today;
}
