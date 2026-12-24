import { createEvents, type EventAttributes } from "ics";
import { isAfter, isBefore, parseISO } from "date-fns";
import { m } from "@/i18n";
import { groupName } from "@/lib/primitives/group";
import type { SemesterDates } from "@/lib/primitives/meta";
import {
  occurrencesOf,
  wallClockInstant,
  type DateRange,
  type Occurrence,
} from "@/lib/primitives/occurrence";
import { Day, getSubjectID, kindLabel, shortHash, type Subject } from "@/lib/primitives/subject";
import { enabledSubjects, type Timetable } from "@/lib/primitives/timetable";
import type { Meeting } from "@/lib/primitives/week";
import { safeFilename } from "@/lib/download";
import { isClassDate, repeatName } from "@/lib/subjects";

const PRODUCT_ID = "zeiteisen/ics";

function dateParts(date: Date): [number, number, number, number, number] {
  return [
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
    date.getUTCHours(),
    date.getUTCMinutes(),
  ];
}

export function descriptionOf(subject: Subject, meeting: Meeting): string {
  return [
    subject.group ? m.subject_group({ group: groupName(subject.group) }) : null,
    meeting.professor || null,
    repeatName(subject.repeat),
  ]
    .filter(Boolean)
    .join("\n");
}

// Stable: an export imported again updates its events instead of doubling them. The
// rest of the subject is left out on purpose, so a changed room updates them, too.
export function uidOf(
  profileName: string,
  timetableName: string,
  { subject, meeting, date }: Occurrence,
): string {
  const day = [date.getFullYear(), date.getMonth() + 1, date.getDate()].join("-");
  const { hour, minute } = meeting.startTime;
  return `${shortHash([profileName, timetableName, getSubjectID(subject), day, hour, minute])}@zeiteisen`;
}

export function eventOf(
  { subject, meeting, date }: Occurrence,
  timetableName: string,
  uid?: string,
): EventAttributes {
  const description = descriptionOf(subject, meeting);
  return {
    ...(uid ? { uid } : {}),
    title: `${subject.name} (${kindLabel(subject.kind)}) · ${timetableName}`,
    start: dateParts(wallClockInstant(date, meeting.startTime)),
    end: dateParts(wallClockInstant(date, meeting.endTime)),
    startInputType: "utc",
    startOutputType: "utc",
    endInputType: "utc",
    endOutputType: "utc",
    ...(meeting.location ? { location: meeting.location } : {}),
    ...(description ? { description } : {}),
  };
}

// The week view shows a block seminar in the lecture-free weeks, so the file holds
// it, too.
export function lectureExportRange(
  timetables: readonly Timetable[],
  lecture: DateRange,
): DateRange {
  let { start, end } = lecture;
  for (const timetable of timetables) {
    for (const { subject } of enabledSubjects(timetable)) {
      if (subject.repeat.type !== "I") continue;
      for (const { date } of subject.repeat.dates) {
        if (!isClassDate(date)) continue;
        const day = parseISO(date);
        if (isBefore(day, start)) start = day;
        if (isAfter(day, end)) end = day;
      }
    }
  }
  return { start, end };
}

// `other` is the university's column "Block / n.V. / Samstag": no weekday, no date.
export function undatedClasses(timetables: readonly Timetable[]): Subject[] {
  return timetables.flatMap((timetable) =>
    enabledSubjects(timetable)
      .map(({ subject }) => subject)
      .filter(({ repeat }) => repeat.type !== "I" && repeat.day === Day.other),
  );
}

export type IcsFile = { filename: string; text: string; count: number };

// One file per profile (user decision). One VEVENT per Termin, as G1 or U2 have no
// RRULE form, and in UTC, which needs no VTIMEZONE.
export function icsFile(
  timetables: readonly Timetable[],
  dates: SemesterDates | null,
  range: DateRange,
  profileName: string,
): { file: IcsFile | null; error: string | null } {
  const used = new Map<string, number>();
  const events: EventAttributes[] = [];

  for (const timetable of timetables) {
    const enabled = enabledSubjects(timetable).map(({ subject }) => subject);
    for (const occurrence of occurrencesOf(enabled, range, dates)) {
      const uid = uidOf(profileName, timetable.name, occurrence);
      const seen = used.get(uid) ?? 0;
      used.set(uid, seen + 1);
      events.push(eventOf(occurrence, timetable.name, seen === 0 ? uid : `${seen}-${uid}`));
    }
  }
  if (events.length === 0) return { file: null, error: null };

  const { error, value } = createEvents(events, { productId: PRODUCT_ID, calName: profileName });
  if (error || !value) return { file: null, error: error?.message ?? profileName };
  return {
    file: { filename: `${safeFilename(profileName)}.ics`, text: value, count: events.length },
    error: null,
  };
}
