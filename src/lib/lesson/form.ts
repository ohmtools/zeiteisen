import { isUsableDay } from "~/lib/days";
import { readGroup, writtenGroup } from "~/lib/model/groups";
import {
  type Column,
  inOrderOfDates,
  isHashable,
  type Kind,
  KINDS,
  type Lesson,
  type Rhythm,
  sameLesson,
  type Slot,
} from "~/lib/model/lesson";
import { eachTextOnce, typedName } from "~/lib/model/names";
import { clockText } from "~/lib/time/labels";

/** Times as "08:00", `""` while nothing is typed */
export interface Times {
  start: string;
  end: string;
}

export interface SlotFields extends Times {
  room: string;
  lecturer: string;
}

export interface DateFields extends SlotFields {
  /** `""` or, mistyped, the year 26 */
  day: string;
}

/** What stands in the form, all of it as typed */
export interface LessonForm {
  name: string;
  kinds: Kind[];
  /** `""`: none */
  degreeProgram: string;
  group: string;
  rhythm: Rhythm;
  /** For all rhythms but the listed dates, which keep both all the same */
  column: Column;
  weekly: SlotFields;
  /** For the listed dates */
  dates: DateFields[];
  note: string;
  isOnDemand: boolean;
}

const EMPTY: LessonForm = {
  name: "",
  kinds: ["SU"],
  degreeProgram: "",
  group: "",
  rhythm: "A",
  column: "monday",
  weekly: { start: "", end: "", room: "", lecturer: "" },
  dates: [],
  note: "",
  isOnDemand: false,
};

export const timesOf = ({ start, end }: Slot): Times => ({
  start: clockText(start),
  end: clockText(end),
});

/** As a field shows it: it holds one line, and without its break the words on both sides would be one. */
export const inOneLine = (text: string) =>
  text.replace(/\s+/g, (blanks) => (/[\n\r]/.test(blanks) ? " " : blanks));

const fieldsOf = (slot: Slot): SlotFields => ({
  ...timesOf(slot),
  room: inOneLine(slot.room),
  lecturer: inOneLine(slot.lecturer),
});

const byClock = (a: DateFields, b: DateFields) => {
  const [first, second] = [a, b].map(
    ({ day, start, end }) => `${day} ${start} ${end}`,
  );
  return first < second ? -1 : first > second ? 1 : 0;
};

export function formOf(lesson?: Lesson): LessonForm {
  if (!lesson) return structuredClone(EMPTY);
  const { when } = lesson;
  const dates =
    when.rhythm === "I"
      ? when.dates
          .map((date) => ({ day: date.day, ...fieldsOf(date) }))
          .sort(byClock)
      : [];
  const { day: _, ...last } = dates.at(-1) ?? { day: "", ...EMPTY.weekly };
  return {
    name: inOneLine(lesson.name),
    kinds: [...new Set(lesson.kinds)],
    degreeProgram: lesson.degreeProgram ?? "",
    group: lesson.group ? writtenGroup(lesson.group) : "",
    rhythm: when.rhythm,
    column: when.rhythm === "I" ? "monday" : when.column,
    weekly: when.rhythm === "I" ? last : fieldsOf(when),
    dates,
    note: inOneLine(lesson.note ?? ""),
    isOnDemand: lesson.isOnDemand,
  };
}

/** Their order is a part of the lesson: a kind put off and on again must not make another one of it. */
export const kindsInOrder = (stored: Kind[], picked: Kind[]): Kind[] =>
  [...new Set([...stored, ...KINDS])].filter((kind) => picked.includes(kind));

/** What to choose from: the lesson's own stays, or an edit would drop it without a word. */
export const programsFor = (known: string[], own: string, language: string) =>
  eachTextOnce([own, ...known])
    .filter(Boolean)
    .sort(new Intl.Collator(language).compare);

function minutesOf(text: string) {
  const [, hours, minutes] = /^(\d\d?):(\d\d)$/.exec(text)?.map(Number) ?? [];
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : undefined;
}

/** Keys of the texts */
export type Problem =
  | "nameMissing"
  | "kindMissing"
  | "groupInvalid"
  | "timesInvalid"
  | "dateMissing"
  | "dateInvalid"
  | "apostropheRefused";

type SlotName = "weekly" | `${number}`;
/** "2.room" is the room of the third date. */
export type Field =
  | "name"
  | "degreeProgram"
  | "kinds"
  | "group"
  | "dates"
  | "note"
  | `${SlotName}.${"times" | "room" | "lecturer"}`
  | `${number}.day`;
type Problems = Partial<Record<Field, Problem>>;

const textProblem = (text: string): Problem | undefined =>
  isHashable(text.trim()) ? undefined : "apostropheRefused";

function timesProblem(times: Times): Problem | undefined {
  const [start, end] = [minutesOf(times.start), minutesOf(times.end)];
  return start !== undefined && end !== undefined && start < end
    ? undefined
    : "timesInvalid";
}

const slotProblems = (name: SlotName, slot: SlotFields): Problems => ({
  [`${name}.times`]: timesProblem(slot),
  [`${name}.room`]: textProblem(slot.room),
  [`${name}.lecturer`]: textProblem(slot.lecturer),
});

function whenProblems({ rhythm, weekly, dates }: LessonForm): Problems {
  if (rhythm !== "I") return slotProblems("weekly", weekly);
  if (dates.length === 0) return { dates: "dateMissing" };
  return Object.assign(
    {},
    ...dates.map((date, i) => ({
      [`${i}.day`]: isUsableDay(date.day) ? undefined : "dateInvalid",
      ...slotProblems(`${i}`, date),
    })),
  );
}

/** What stands against storing the form, for the fields that are shown */
export function problemsOf(form: LessonForm): Problems {
  const group = form.group.trim();
  const all: Problems = {
    name: typedName(form.name) ? textProblem(form.name) : "nameMissing",
    degreeProgram: textProblem(form.degreeProgram),
    kinds: form.kinds.length > 0 ? undefined : "kindMissing",
    group: group && !readGroup(group) ? "groupInvalid" : undefined,
    ...whenProblems(form),
    note: textProblem(form.note),
  };
  return Object.fromEntries(
    Object.entries(all).filter(([, problem]) => problem),
  );
}

/** Trimmed, unless it is what the field showed of a file's text: that stays as it was, to the last space. */
const storedText = (typed: string, own: (string | undefined)[]) =>
  own.find((text) => text !== undefined && inOneLine(text) === typed) ??
  typed.trim();

const slotIn = (fields: SlotFields, own: Slot[]): Slot => ({
  start: minutesOf(fields.start)!,
  end: minutesOf(fields.end)!,
  room: storedText(
    fields.room,
    own.map(({ room }) => room),
  ),
  lecturer: storedText(
    fields.lecturer,
    own.map(({ lecturer }) => lecturer),
  ),
});

/** Every listed date is one. */
export const slotsOf = ({ when }: Lesson): Slot[] =>
  when.rhythm === "I" ? when.dates : [when];

/** Those of the date's own day and start first: two texts may read the same in one line. */
const nearestTo = (date: DateFields, own: Slot[]) => {
  const ofDay = own.filter((slot) => "day" in slot && slot.day === date.day);
  const ofStart = ofDay.filter(({ start }) => clockText(start) === date.start);
  return [...ofStart, ...ofDay, ...own];
};

/** The lesson a form without problems stands for. `edited`: what its fields were filled with */
function lessonIn(form: LessonForm, edited?: Lesson): Lesson {
  const degreeProgram = storedText(form.degreeProgram, [edited?.degreeProgram]);
  const group = readGroup(form.group.trim());
  const note = storedText(form.note, [edited?.note]);
  const own = edited ? slotsOf(edited) : [];
  const isOfKinds = (kinds: Kind[]) =>
    [...new Set(kinds)].join() === form.kinds.join();
  return {
    name: storedText(form.name, [edited?.name]),
    kinds: [...(edited && isOfKinds(edited.kinds) ? edited.kinds : form.kinds)],
    ...(degreeProgram && { degreeProgram }),
    ...(group && { group }),
    isOnDemand: form.isOnDemand,
    ...((note || edited?.note === "") && { note }),
    when:
      form.rhythm === "I"
        ? {
            rhythm: "I",
            dates: inOrderOfDates(
              form.dates.map((date) => ({
                day: date.day,
                ...slotIn(date, nearestTo(date, own)),
              })),
            ),
          }
        : {
            rhythm: form.rhythm,
            column: form.column,
            ...slotIn(form.weekly, own),
          },
  };
}

export type Reading =
  | { problems: Problems; lesson?: undefined }
  | { problems?: undefined; lesson: Lesson };

export function readForm(form: LessonForm, edited?: Lesson): Reading {
  const problems = problemsOf(form);
  return Object.keys(problems).length > 0
    ? { problems }
    : { lesson: lessonIn(form, edited) };
}

export type Check = Reading & {
  /** It would be stored as it is: spaces around a file's texts are no difference. */
  isUnchanged: boolean;
  /** Another lesson of the timetable is this very one. */
  isThere: boolean;
};

/** The form beside the lessons of its timetable. `place`: of the edited one */
export function checked(
  form: LessonForm,
  lessons: Lesson[],
  place?: number,
): Check {
  const edited = place === undefined ? undefined : lessons[place];
  const reading = readForm(form, edited);
  const { lesson } = reading;
  if (!lesson) return { ...reading, isUnchanged: false, isThere: false };
  const isUnchanged =
    edited !== undefined &&
    sameLesson(lessonIn(formOf(edited)), lessonIn(form));
  return {
    ...reading,
    isUnchanged,
    isThere:
      !isUnchanged &&
      lessons.some((other, i) => i !== place && sameLesson(other, lesson)),
  };
}
