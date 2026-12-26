import * as v from "valibot";

import type { Day } from "~/lib/days";
import { day, filledText, record, wholeNumber } from "./checks";
import { type Group, MOST_GROUPS } from "./groups";

export const KINDS = ["SU", "Pr", "Ue", "Tu", "S", "WF"] as const;
export type Kind = (typeof KINDS)[number];

export const COLUMNS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "other",
] as const;
export type Column = (typeof COLUMNS)[number];

export const WEEKLY_RHYTHMS = [
  "A",
  "G",
  "U",
  "G1",
  "G2",
  "U1",
  "U2",
  "SH1",
  "SH2",
] as const;
export type WeeklyRhythm = (typeof WEEKLY_RHYTHMS)[number];
export type Rhythm = WeeklyRhythm | "I";

/** `start` and `end` in minutes since midnight */
export interface Slot {
  start: number;
  end: number;
  /** `""`: none is said */
  room: string;
  lecturer: string;
}

export interface Weekly extends Slot {
  rhythm: WeeklyRhythm;
  column: Column;
}

export interface SingleDate extends Slot {
  day: Day;
}

/** On these days only, in their order, none twice */
export interface Dated {
  rhythm: "I";
  dates: SingleDate[];
}

/** One entry of a timetable file. A field left out is absent, never `undefined`. */
export interface Lesson {
  name: string;
  /** At least one; their order counts, and one may stand there twice */
  kinds: Kind[];
  /** As a file of the degree programs is called */
  degreeProgram?: string;
  group?: Group;
  isOnDemand: boolean;
  note?: string;
  when: Weekly | Dated;
}

/** Without an apostrophe that would make two lessons one in the text that is hashed */
export const isHashable = (text: string) =>
  /^(?:[^']|'(?![,\]}]))*$/.test(text);

const hashable = v.check(isHashable, "apostropheBeforeSign");
const text = v.pipe(v.string(), hashable);

const wholeFrom = (least: number, most: number) =>
  v.pipe(wholeNumber, v.minValue(least), v.maxValue(most));

const time = record({ hour: wholeFrom(0, 23), minute: wholeFrom(0, 59) });
type Time = v.InferOutput<typeof time>;

const minutesOf = ({ hour, minute }: Time) => hour * 60 + minute;
const timeOf = (minutes: number): Time => ({
  hour: Math.floor(minutes / 60),
  minute: minutes % 60,
});

const slot = {
  professor: v.optional(text, ""),
  location: v.optional(text, ""),
  startTime: time,
  endTime: time,
};
type StoredSlot = v.InferOutput<v.ObjectSchema<typeof slot, undefined>>;

const endsAfterStart = <Stored extends StoredSlot>() =>
  v.forward(
    v.check<Stored, "endBeforeStart">(
      ({ startTime, endTime }) => minutesOf(startTime) < minutesOf(endTime),
      "endBeforeStart",
    ),
    ["endTime"] as never,
  );

const slotOf = (stored: StoredSlot): Slot => ({
  start: minutesOf(stored.startTime),
  end: minutesOf(stored.endTime),
  room: stored.location,
  lecturer: stored.professor,
});

const storedSlot = ({ start, end, room, lecturer }: Slot): StoredSlot => ({
  professor: lecturer,
  location: room,
  startTime: timeOf(start),
  endTime: timeOf(end),
});

const weekly = v.pipe(
  v.object({
    type: v.picklist(WEEKLY_RHYTHMS),
    day: v.picklist(COLUMNS),
    ...slot,
  }),
  endsAfterStart(),
  v.transform((stored): Weekly => ({
    rhythm: stored.type,
    column: stored.day,
    ...slotOf(stored),
  })),
);

const singleDate = v.pipe(
  record({ date: day, ...slot }),
  endsAfterStart(),
  v.transform((stored): SingleDate => ({
    day: stored.date,
    ...slotOf(stored),
  })),
);

const hashedTime = (minutes: number) => {
  const { hour, minute } = timeOf(minutes);
  return `{hour:${hour},minute:${minute}}`;
};

/** As `hash.ts` hashes it: the order of the dates goes by it. */
const hashedDate = ({ day, start, end, room, lecturer }: SingleDate) =>
  `{date:'${day}',endTime:${hashedTime(end)},location:'${room}',professor:'${lecturer}',startTime:${hashedTime(start)}}`;

/** In the order in which they are hashed, each once */
export function inOrderOfDates(dates: SingleDate[]): SingleDate[] {
  if (dates.length < 2) return dates;
  const byText = new Map(dates.map((date) => [hashedDate(date), date]));
  return [...byText.keys()].sort().map((text) => byText.get(text)!);
}

const dated = v.pipe(
  v.object({
    type: v.literal("I"),
    dates: v.pipe(v.array(singleDate), v.nonEmpty()),
  }),
  v.transform(({ dates }): Dated => ({
    rhythm: "I",
    dates: inOrderOfDates(dates),
  })),
);

const group = v.pipe(
  record({
    category: wholeFrom(1, MOST_GROUPS),
    index: v.pipe(wholeNumber, v.minValue(1)),
  }),
  v.check(({ category, index }) => index <= category, "groupIndexTooLarge"),
);

/** [format] Its order is the one mistakes in a file are told in. */
export const LessonSchema: v.GenericSchema<unknown, Lesson> = v.pipe(
  record({
    repeat: v.variant("type", [weekly, dated]),
    name: v.pipe(filledText, hashable),
    kind: v.pipe(v.array(v.picklist(KINDS)), v.nonEmpty()),
    degreeProgram: v.optional(v.pipe(filledText, hashable)),
    group: v.optional(group),
    onDemand: v.optional(v.boolean(), false),
    note: v.optional(text),
  }),
  v.transform(({ repeat, kind, onDemand, ...rest }): Lesson => ({
    ...rest,
    kinds: kind,
    isOnDemand: onDemand,
    when: repeat,
  })),
);

/** [format] As files and the storage hold it, always in this order */
export const storedLesson = ({ when, ...lesson }: Lesson) => ({
  repeat:
    when.rhythm === "I"
      ? {
          type: when.rhythm,
          dates: when.dates.map((date) => ({
            date: date.day,
            ...storedSlot(date),
          })),
        }
      : { type: when.rhythm, day: when.column, ...storedSlot(when) },
  name: lesson.name,
  kind: lesson.kinds,
  degreeProgram: lesson.degreeProgram,
  group: lesson.group,
  onDemand: lesson.isOnDemand,
  note: lesson.note,
});

const written = (lesson: Lesson) => JSON.stringify(storedLesson(lesson));

/** Whether both say the same: an empty note is another one than none. */
export const sameLesson = (a: Lesson, b: Lesson) =>
  a === b || written(a) === written(b);
