import { addDays, parseISO } from "date-fns";
import {
  Day,
  formatTime,
  getSubjectID,
  isIsoDate,
  Kind,
  kindLabel,
  minutesOf,
  type DegreeProgram,
  type Repeat,
  type RepeatType,
  type Subject,
  type Time,
} from "@/lib/primitives/subject";
import { getLocale, localized, m } from "@/i18n";
import { sameName } from "@/lib/primitives/name";
import { DAYS, dayOf } from "@/lib/primitives/week";
import {
  degreeTableOf,
  infoEntry,
  splitVariant,
  type DegreeTable,
  type Overrides,
} from "@/lib/primitives/overrides";

export function subjectName(
  name: string,
  degreeProgram: DegreeProgram | undefined,
  tables: Overrides["degrees"],
): string {
  const table = degreeTableOf(programIn(tables, degreeProgram), tables);
  return table ? nameIn(name, table) : name;
}

// Up to where a browser may first wrap the name, `null` where it may not.
export function firstPart(name: string): string | null {
  return name.match(/^[^\s–-]+(?:[–-]|(?=\s))/)?.[0] ?? null;
}

export function programIn(
  tables: Overrides["degrees"],
  degreeProgram: DegreeProgram | undefined,
): DegreeProgram | undefined {
  if (!degreeProgram || degreeProgram in tables) return degreeProgram;
  return Object.keys(tables).find((program) => sameName(program, degreeProgram));
}

function nameIn(name: string, table: DegreeTable): string {
  const entry = infoEntry(name, table);
  if (entry) return localized(entry.name);
  const split = splitVariant(name);
  return split ? `${nameIn(split[0], table)} / ${split[1]}` : name;
}

export function kindName(kind: Kind): string {
  switch (kind) {
    case Kind.Lecture:
      return m.kind_lecture();
    case Kind.Laboratory:
      return m.kind_laboratory();
    case Kind.Exercise:
      return m.kind_exercise();
    case Kind.Tutorial:
      return m.kind_tutorial();
    case Kind.Seminar:
      return m.kind_seminar();
    case Kind.Elective:
      return m.kind_elective();
  }
}

export function kindNames(kinds: Kind[]): string {
  return kinds.map(kindName).join(", ");
}

export function dayName(day: Day): string {
  switch (day) {
    case Day.Monday:
      return m.day_monday();
    case Day.Tuesday:
      return m.day_tuesday();
    case Day.Wednesday:
      return m.day_wednesday();
    case Day.Thursday:
      return m.day_thursday();
    case Day.Friday:
      return m.day_friday();
    case Day.other:
      return m.grid_other();
  }
}

export function timeRangeLabel(slot: { startTime: Time; endTime: Time }): string {
  return `${formatTime(slot.startTime)}–${formatTime(slot.endTime)}`;
}

// A year typed with two digits is the year 26, a date to the schema: the editor
// refuses it, and a stored one must not stretch a walk week by week.
export function isClassDate(date: string): boolean {
  return isIsoDate(date) && date >= "2000" && date < "2100";
}

export function dateLabel(date: string): string {
  return new Intl.DateTimeFormat(getLocale(), {
    weekday: "short",
    day: "numeric",
    month: "numeric",
  }).format(parseISO(date));
}

export function dayDateLabel(date: string): string {
  const day = parseISO(date);
  const weekday = dayOf(day);
  // Some browsers end a short German weekday with a dot.
  const name =
    weekday === Day.other
      ? new Intl.DateTimeFormat(getLocale(), { weekday: "short" }).format(day).replace(/\.$/, "")
      : dayName(weekday);
  return `${name} ${shortDate(day)}`;
}

export function shortDate(date: Date, withMonth = true): string {
  return new Intl.DateTimeFormat(
    getLocale(),
    withMonth ? { day: "numeric", month: "numeric" } : { day: "numeric" },
  ).format(date);
}

export function dateOf(weekStart: Date, day: Day): Date {
  return addDays(weekStart, DAYS.indexOf(day));
}

export function slotShort(slot: { startTime: Time }): string {
  return formatTime(slot.startTime);
}

export function slotLabel(slot: { day: Day; startTime: Time; endTime: Time }): string {
  return `${dayName(slot.day)} ${timeRangeLabel(slot)}`;
}

type ListedDates = Extract<Repeat, { type: "I" }>["dates"];

export function datesByClock(dates: ListedDates): ListedDates {
  return [...dates].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      minutesOf(a.startTime) - minutesOf(b.startTime) ||
      minutesOf(a.endTime) - minutesOf(b.endTime),
  );
}

export function datesLabel(
  dates: ListedDates,
  time: (slot: { startTime: Time; endTime: Time }) => string,
): string {
  const [first] = datesByClock(dates);
  const start = `${dateLabel(first.date)} ${time(first)}`;
  return dates.length === 1 ? start : m.slot_dates_from({ count: dates.length, start });
}

export function repeatLabel(repeat: Repeat): string {
  return repeat.type === "I" ? datesLabel(repeat.dates, timeRangeLabel) : slotLabel(repeat);
}

export function subjectLabel(subject: Subject): string {
  return `${subject.name} (${kindLabel(subject.kind)})`;
}

export function classLabel(subject: Subject): string {
  const { repeat } = subject;
  return [getSubjectID(subject), repeatLabel(repeat), rhythmShort(repeat)]
    .filter(Boolean)
    .join(" · ");
}

export function repeatTypeName(type: RepeatType): string {
  switch (type) {
    case "A":
      return m.repeat_weekly();
    case "I":
      return m.repeat_dates();
    case "G":
      return m.repeat_even();
    case "U":
      return m.repeat_odd();
    case "SH1":
      return m.repeat_first_half();
    case "SH2":
      return m.repeat_second_half();
    case "G1":
      return m.repeat_even_first();
    case "G2":
      return m.repeat_even_second();
    case "U1":
      return m.repeat_odd_first();
    case "U2":
      return m.repeat_odd_second();
  }
}

export function repeatName(repeat: Repeat): string | null {
  if (repeat.type === "A" || repeat.type === "I") return null;
  return repeatTypeName(repeat.type);
}

export function rhythmShortest(repeat: Repeat): string | null {
  if (repeat.type === "G") return m.rhythm_even_short();
  if (repeat.type === "U") return m.rhythm_odd_short();
  return rhythmShort(repeat);
}

export function rhythmShort(repeat: Repeat): string | null {
  switch (repeat.type) {
    case "A":
    case "I":
      return null;
    case "G":
      return m.rhythm_even();
    case "U":
      return m.rhythm_odd();
    default:
      return repeat.type;
  }
}
