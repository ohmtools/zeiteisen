import { serialize } from "ohash";
import {
  Day,
  Kind,
  minutesOf,
  type Repeat,
  sameSubject,
  type Subject,
  type Time,
} from "@/lib/primitives/subject";
import { enabledSubjects, type Timetable, type TimetableName } from "@/lib/primitives/timetable";
import { addWeeks } from "date-fns";
import type { SemesterDates } from "@/lib/primitives/meta";
import {
  compareMeetings,
  DAYS,
  eventsForWeek,
  generalColumn,
  meetingsInWeek,
  meetingsOf,
  type Meeting,
  type WeekEvents,
} from "@/lib/primitives/week";

export type Entry = {
  key: string;
  timetableName: TimetableName;
  // Not the `SubjectID`: that is not unique.
  index: number;
  subject: Subject;
  day: Day;
  meeting: Meeting;
  dates: string[];
};

export const keyOf = (entries: readonly Entry[]) => entries.map((entry) => entry.key).join("+");

type Enabled = { timetableName: TimetableName; index: number; subject: Subject };

function enabledOf(timetables: readonly Timetable[]): Enabled[] {
  return timetables.flatMap((timetable) =>
    enabledSubjects(timetable).map((one) => ({ timetableName: timetable.name, ...one })),
  );
}

function entryOf(
  { timetableName, index, subject }: Enabled,
  n: number,
  day: Day,
  meeting: Meeting,
  dates: string[],
): Entry {
  return {
    key: `${timetableName}/${index}/${n}`,
    timetableName,
    index,
    subject,
    day,
    meeting,
    dates,
  };
}

// The key holds the class's place in the list, which another class takes when
// one before it is deleted.
export function stillShown(opened: readonly Entry[], entries: readonly Entry[]): Entry[] {
  return opened.flatMap((was) => {
    const now = entries.find((entry) => entry.key === was.key);
    return now && sameSubject(now.subject, was.subject) ? [now] : [];
  });
}

export function generalEntries(timetables: readonly Timetable[]): Entry[] {
  return enabledOf(timetables).flatMap((enabled) => {
    const { repeat } = enabled.subject;
    const day = generalColumn(repeat);
    if (repeat.type !== "I") {
      return [entryOf(enabled, 0, day, meetingsOf(repeat)[0], [])];
    }
    const same = new Map<string, { meeting: Meeting; dates: string[] }>();
    for (const meeting of meetingsOf(repeat)) {
      const { professor, location, startTime, endTime, date } = meeting;
      const key = serialize({ professor, location, startTime, endTime });
      const group = same.get(key) ?? { meeting, dates: [] };
      if (date !== null) group.dates.push(date);
      same.set(key, group);
    }
    return [...same.values()].map(({ meeting, dates }, n) =>
      entryOf(enabled, n, day, meeting, dates),
    );
  });
}

export function weekEntries(
  timetables: readonly Timetable[],
  weekStart: Date,
  events: WeekEvents,
): Entry[] {
  return enabledOf(timetables).flatMap((enabled) => {
    const { repeat } = enabled.subject;
    return meetingsInWeek(repeat, weekStart, events).map((meeting, n) =>
      entryOf(
        enabled,
        n,
        meeting.day,
        meeting,
        repeat.type === "I" && meeting.date !== null ? [meeting.date] : [],
      ),
    );
  });
}

export const WEEK_FILTERS = ["all", "even", "odd"] as const;
export type WeekFilter = (typeof WEEK_FILTERS)[number];

export function isWeekFilter(value: unknown): value is WeekFilter {
  return WEEK_FILTERS.some((filter) => filter === value);
}

// G and U only (user decision): the four-week rhythms stay and show their code.
export function weekFilterMatches(repeat: Repeat, filter: WeekFilter): boolean {
  if (filter === "even") return repeat.type !== "U";
  if (filter === "odd") return repeat.type !== "G";
  return true;
}

// Walks up to a year: only for an empty week.
export function nextWeekWithEntries(
  timetables: readonly Timetable[],
  dates: SemesterDates | null,
  weekStart: Date,
): { start: Date; first: Meeting } | null {
  for (let n = 1; n <= 52; n++) {
    const start = addWeeks(weekStart, n);
    const entries = weekEntries(timetables, start, eventsForWeek(dates, start));
    if (entries.length > 0) {
      const first = entries.map((entry) => entry.meeting).sort(compareMeetings)[0];
      return { start, first };
    }
  }
  return null;
}

// 8 to 19 is a user decision; what lies outside is shown under `other`.
export const FIRST_HOUR = 8;
export const LAST_HOUR = 19;

export function isOutsideHours(slot: { startTime: Time; endTime: Time }): boolean {
  return minutesOf(slot.startTime) < FIRST_HOUR * 60 || minutesOf(slot.endTime) > LAST_HOUR * 60;
}

export type Placed = { entry: Entry; lane: number; lanes: number };

export function layoutDay(entries: Entry[]): Placed[] {
  const sorted = [...entries].sort(
    (a, b) =>
      minutesOf(a.meeting.startTime) - minutesOf(b.meeting.startTime) ||
      minutesOf(b.meeting.endTime) - minutesOf(a.meeting.endTime),
  );

  const placed: Placed[] = [];
  let cluster: Placed[] = [];
  let laneEnds: number[] = [];
  let clusterEnd = -Infinity;

  const flush = () => {
    for (const p of cluster) p.lanes = laneEnds.length;
    placed.push(...cluster);
    cluster = [];
    laneEnds = [];
  };

  for (const entry of sorted) {
    const start = minutesOf(entry.meeting.startTime);
    const end = Math.max(minutesOf(entry.meeting.endTime), start + 15);
    if (start >= clusterEnd) flush();

    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= start);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(0);
    }
    laneEnds[lane] = end;
    clusterEnd = Math.max(clusterEnd, end);
    cluster.push({ entry, lane, lanes: 1 });
  }
  flush();

  return placed;
}

export const WEEKDAYS: readonly Day[] = DAYS.filter((day) => day !== Day.other);

export function columnOf(day: Day, slot: { startTime: Time; endTime: Time }): Day {
  return isOutsideHours(slot) ? Day.other : day;
}

function inList(entry: Entry): boolean {
  return columnOf(entry.day, entry.meeting) === Day.other;
}

// By date, not by weekday: the next exam comes first (user decision, 2026-12-22).
function compareListed(a: Entry, b: Entry): number {
  const [first, second] = [a, b].map(({ dates }) => [...dates].sort()[0] ?? "");
  return first.localeCompare(second) || compareMeetings(a.meeting, b.meeting);
}

export function byDay(entries: Entry[]): { grid: Record<Day, Placed[]>; list: Entry[] } {
  const grid = {} as Record<Day, Placed[]>;
  for (const day of WEEKDAYS) {
    grid[day] = layoutDay(entries.filter((e) => e.day === day && !inList(e)));
  }
  const list = entries.filter(inList).sort(compareListed);
  return { grid, list };
}

// The hours' height goes by it and must not change from week to week: a weekly
// class counts, shown or not. A listed date counts in its own week only, or one
// exam of 30 minutes would stretch the whole semester.
export function shortestMinutes(timetables: readonly Timetable[], shown: readonly Entry[]): number {
  const weekly = enabledOf(timetables)
    .filter(({ subject }) => subject.repeat.type !== "I")
    .flatMap(({ subject }) => meetingsOf(subject.repeat))
    .filter((meeting) => columnOf(meeting.day, meeting) !== Day.other);
  const meetings = [
    ...weekly,
    ...shown.filter((entry) => !inList(entry)).map((entry) => entry.meeting),
  ];
  return Math.min(
    ...meetings.map(({ startTime, endTime }) =>
      Math.max(minutesOf(endTime) - minutesOf(startTime), 15),
    ),
  );
}

const KIND_PRIORITY: readonly Kind[] = [
  Kind.Laboratory,
  Kind.Exercise,
  Kind.Tutorial,
  Kind.Seminar,
  Kind.Elective,
  Kind.Lecture,
];

export function colourKind(kinds: readonly Kind[]): Kind {
  return KIND_PRIORITY.find((kind) => kinds.includes(kind)) ?? Kind.Lecture;
}

// User decision: no lane is narrower, the last one collects what does not fit.
export const MIN_LANE_PX = 48;

export type Shown =
  | { kind: "block"; entry: Entry; lane: number; lanes: number }
  | {
      kind: "collected";
      key: string;
      entries: Entry[];
      lane: number;
      lanes: number;
      // Minutes of the day.
      start: number;
      end: number;
    };

export function fitDay(placed: readonly Placed[], width: number): Shown[] {
  const fits = Math.max(1, Math.floor(width / MIN_LANE_PX));
  const shown: Shown[] = [];
  const clusters = new Map<number, Placed[]>();
  let cluster: Placed[] = [];
  let id = 0;
  const flush = () => {
    if (cluster.length) clusters.set(id++, cluster);
    cluster = [];
  };
  let end = -Infinity;
  for (const one of placed) {
    const start = minutesOf(one.entry.meeting.startTime);
    if (start >= end) flush();
    cluster.push(one);
    end = Math.max(end, minutesOf(one.entry.meeting.endTime), start + 15);
  }
  flush();

  for (const members of clusters.values()) {
    const lanes = members[0].lanes;
    if (lanes <= fits) {
      for (const { entry, lane } of members) shown.push({ kind: "block", entry, lane, lanes });
      continue;
    }
    const last = fits - 1;
    for (const { entry, lane } of members) {
      if (lane < last) shown.push({ kind: "block", entry, lane, lanes: fits });
    }
    const rest = members
      .filter(({ lane }) => lane >= last)
      .map(({ entry }) => entry)
      .sort((a, b) => minutesOf(a.meeting.startTime) - minutesOf(b.meeting.startTime));
    let group: Entry[] = [];
    let groupStart = 0;
    let groupEnd = -Infinity;
    const close = () => {
      if (group.length === 1) {
        shown.push({ kind: "block", entry: group[0], lane: last, lanes: fits });
      } else if (group.length > 1) {
        shown.push({
          kind: "collected",
          key: keyOf(group),
          entries: group,
          lane: last,
          lanes: fits,
          start: groupStart,
          end: groupEnd,
        });
      }
      group = [];
    };
    for (const entry of rest) {
      const start = minutesOf(entry.meeting.startTime);
      const stop = Math.max(minutesOf(entry.meeting.endTime), start + 15);
      if (start >= groupEnd) {
        close();
        groupStart = start;
        groupEnd = stop;
      } else {
        groupEnd = Math.max(groupEnd, stop);
      }
      group.push(entry);
    }
    close();
  }
  return shown;
}
