import { addDays, addWeeks, isAfter, parseISO, startOfISOWeek } from "date-fns";
import { groupName, parseGroupName } from "@/lib/primitives/group";
import type { SemesterDates } from "@/lib/primitives/meta";
import { lectureRange, type DateRange } from "@/lib/primitives/occurrence";
import type { Profile, ProfileName } from "@/lib/primitives/profile";
import {
  Day,
  formatTime,
  kindLabel,
  minutesOf,
  sameSubject,
  type Subject,
} from "@/lib/primitives/subject";
import { enabledSubjects, type Timetable } from "@/lib/primitives/timetable";
import { DAYS, dayOf, eventsForWeek, isoDay, isoWeek } from "@/lib/primitives/week";
import { weekEntries, type Entry } from "@/lib/layout";
import { isClassDate } from "@/lib/subjects";
import {
  DATE,
  insertInline,
  insertLine,
  labelParts,
  labelReadings,
  notesLines,
  TIME,
  type LabelParts,
  type MentionFields,
  type NotesLine,
  type NotesPiece,
} from "@/lib/notes";

// In the first load, for the marks in the grid (~5 KB gzip with `notes.ts` and the
// messages).
export type MentionTarget = MentionFields;

export { labelParts };

type OneTarget = MentionTarget & { days: [string]; time: string; from: null; until: null };

export function isOne<T extends MentionTarget>(mention: T): mention is T & OneTarget {
  return (
    mention.days.length === 1 &&
    mention.time !== null &&
    mention.from === null &&
    mention.until === null
  );
}

export function isEvery(mention: MentionTarget): boolean {
  return mention.days.length === 0 && mention.from === null && mention.until === null;
}

export function withLabel(mention: MentionTarget, label: string): string {
  const dates = [
    ...mention.days,
    mention.from && `${mention.from}+`,
    mention.until && `${mention.until}-`,
    mention.time,
  ];
  return `@[${[...dates, label].filter(Boolean).join(" ")}]`;
}

function inSpan(mention: MentionTarget, meeting: Entry["meeting"]): boolean {
  if (isEvery(mention)) return true;
  if (meeting.date === null) return false;
  const { date } = meeting;
  const start = formatTime(meeting.startTime);
  if (mention.days.includes(date) && (mention.time === null || start === mention.time)) return true;
  const { from, until, time } = mention;
  const after =
    from !== null && (date > from || (date === from && (time === null || start >= time)));
  const before =
    until !== null && (date < until || (date === until && (time === null || start <= time)));
  if (from !== null && until !== null) return from <= until ? after && before : after || before;
  return after || before;
}

function isDays(mention: MentionTarget): boolean {
  return mention.days.length > 0 && mention.from === null && mention.until === null;
}

export function lastDay(mention: MentionTarget): string | null {
  const { days, from, until } = mention;
  if (isEvery(mention) || (from !== null && (until === null || from > until))) return null;
  return (
    [...days, until]
      .filter((day) => day !== null)
      .sort()
      .at(-1) ?? null
  );
}

function labelName(name: string): string {
  return name
    .replace(/@\[|[\]\n]/g, " ")
    .trim()
    .split(/\s+/)
    .map((word) =>
      TIME.test(word)
        ? word.replace(":", "h")
        : DATE.test(word)
          ? word.replace("-", "/").replace("-", "/")
          : word,
    )
    .join(" ");
}

export function mentionLabel(subject: Subject): string {
  return [
    labelName(subject.name),
    kindLabel(subject.kind),
    subject.group ? groupName(subject.group) : null,
  ]
    .filter((part) => part !== null)
    .join(" ");
}

export function mentionToken(entry: Entry): string {
  return `@[${entry.meeting.date} ${formatTime(entry.meeting.startTime)} ${mentionLabel(entry.subject)}]`;
}

export function classToken(subject: Subject): string {
  return `@[${mentionLabel(subject)}]`;
}

// Room, lecturer and end do not count: a change of room keeps the link.
export function mentionMatches(
  mention: MentionTarget,
  entry: Pick<Entry, "subject" | "meeting">,
): boolean {
  if (!isOne(mention)) {
    return fitting(mention.label, entry.subject) !== undefined && inSpan(mention, entry.meeting);
  }
  return (
    entry.meeting.date === mention.days[0] &&
    formatTime(entry.meeting.startTime) === mention.time &&
    namesClass(mention.label, entry.subject)
  );
}

// The general view has no dates: there only a link to every one of a class marks its blocks.
export function marksBlock(
  mention: MentionTarget,
  entry: Pick<Entry, "subject" | "meeting">,
  general: boolean,
): boolean {
  return (!general || isEvery(mention)) && mentionMatches(mention, entry);
}

const isSpan = (mention: MentionTarget) => mention.from !== null || mention.until !== null;

// Only blocks on days some link names are compared, all of them once a link names a
// class or a span.
export function notedKeys(
  mentions: readonly MentionTarget[],
  entries: readonly Entry[],
  general: boolean,
): Set<string> {
  const days = new Set(mentions.filter((one) => !isSpan(one)).flatMap((one) => one.days));
  const anyDay = mentions.some((one) => isEvery(one) || isSpan(one));
  const marked = entries.filter(
    (entry) =>
      (anyDay || (entry.meeting.date !== null && days.has(entry.meeting.date))) &&
      mentions.some((mention) => marksBlock(mention, entry, general)),
  );
  return new Set(marked.map((entry) => entry.key));
}

// `next`: the Termin the link leads to.
export function showsMention(
  mention: MentionTarget,
  next: Entry,
  onScreen: readonly Entry[],
  general: boolean,
): boolean {
  return onScreen.some((entry) =>
    general
      ? marksBlock(mention, entry, true)
      : entry.key === next.key && entry.meeting.date === next.meeting.date,
  );
}

export function withMentionTask(notes: string, entry: Entry): { text: string; caret: number } {
  const line = insertLine(notes, notes.length, "- [ ] ");
  return insertInline(line.text, line.caret, mentionToken(entry));
}

function sameName(subject: Subject, parts: LabelParts): boolean {
  return labelName(subject.name).toLowerCase() === parts.name.toLowerCase();
}

export function namesClass(label: string, subject: Subject): boolean {
  return labelReadings(label).some((parts) => sameClass(parts, subject));
}

function fitting(label: string, subject: Subject): LabelParts | undefined {
  return labelReadings(label).find((parts) => fits(parts, subject));
}

export function partsFor(label: string, subject: Subject): LabelParts | null {
  return fitting(label, subject) ?? labelReadings(label)[0] ?? null;
}

function sameClass(parts: LabelParts, subject: Subject) {
  return (
    sameName(subject, parts) &&
    parts.kinds !== null &&
    parts.kinds.length === subject.kind.length &&
    parts.kinds.every((kind) => subject.kind.includes(kind)) &&
    (subject.group ? groupName(subject.group) : "") === (parts.group ?? "")
  );
}

// `@[ma3 ue]` fits an "MA3 SU,Ue", too: any case, the kind among others (user
// decisions).
function fits(parts: LabelParts, subject: Subject) {
  return (
    sameName(subject, parts) &&
    (parts.kinds === null || parts.kinds.every((kind) => subject.kind.includes(kind))) &&
    (parts.group === null ||
      (subject.group !== undefined && groupName(subject.group) === parts.group))
  );
}

function labelLike(parts: LabelParts, subject: Subject): string {
  const shaped = [
    labelName(subject.name),
    parts.kinds !== null ? kindLabel(parts.kinds) : null,
    parts.group !== null && subject.group ? groupName(subject.group) : null,
  ]
    .filter((part) => part !== null)
    .join(" ");
  return fitting(shaped, subject) ? shaped : mentionLabel(subject);
}

export type Mention = Extract<NotesPiece, { kind: "mention" }> & {
  line: NotesLine;
  heading: string;
};

export function mentionsIn(lines: readonly NotesLine[]): Mention[] {
  const found: Mention[] = [];
  let heading = "";
  for (const line of lines) {
    if (line.heading) heading = plainText(line.pieces);
    for (const piece of line.pieces) {
      if (piece.kind !== "mention") continue;
      found.push({ ...piece, line, heading: line.heading ? "" : heading });
    }
  }
  return found;
}

export function onePerLine(mentions: readonly Mention[]): Mention[] {
  return mentions.filter(({ line }, i) => line !== mentions[i - 1]?.line);
}

export function plainText(pieces: readonly NotesPiece[], skip?: number): string {
  return pieces
    .map((piece) =>
      piece.start === skip ? "" : piece.kind === "mention" ? piece.label : piece.text,
    )
    .join("")
    .replace(/\s+/g, " ")
    .replace(/ ([,.;:!?])/g, "$1")
    .trim();
}

export function mentionsOfText(text: string): Mention[] {
  return mentionsIn(notesLines(text));
}

function allOn(timetable: Timetable): Timetable {
  return { ...timetable, subjects: timetable.subjects.withMappedExtra(() => ({ enabled: true })) };
}

// The grid's own weeks, so days off and the lecture period count as there.
function dayLookup(dates: SemesterDates | null) {
  const weeks = new Map<string, Entry[]>();
  return (profile: Profile, all: boolean, date: string): Entry[] => {
    const day = parseISO(date);
    if (Number.isNaN(day.getTime())) return [];
    const start = startOfISOWeek(day);
    const key = `${profile.name}/${all}/${start.getTime()}`;
    let entries = weeks.get(key);
    if (!entries) {
      const timetables = all ? profile.timetables.map(allOn) : profile.timetables;
      entries = weekEntries(timetables, start, eventsForWeek(dates, start));
      weeks.set(key, entries);
    }
    return entries.filter((entry) => entry.meeting.date === date);
  };
}

function classLookup(dates: SemesterDates | null, today: Date) {
  const built = new Map<string, Entry[]>();
  return (profile: Profile, all: boolean): Entry[] => {
    const key = `${profile.name}/${all}`;
    let entries = built.get(key);
    if (!entries) {
      const timetables = all ? profile.timetables.map(allOn) : profile.timetables;
      entries = seriesIn(timetables, dates, pickerRange(timetables, dates, today))
        .flatMap((series) => series.dates)
        .sort(byDate);
      built.set(key, entries);
    }
    return entries;
  };
}

function byDate(a: Entry, b: Entry): number {
  return (
    a.meeting.date!.localeCompare(b.meeting.date!) ||
    minutesOf(a.meeting.startTime) - minutesOf(b.meeting.startTime)
  );
}

export function nextOf(entries: readonly Entry[], today: Date): Entry | undefined {
  const from = isoDay(today);
  return entries.find(({ meeting }) => meeting.date! >= from) ?? entries.at(-1);
}

export type MentionStatus =
  | { kind: "ok"; entry: Entry }
  | { kind: "off"; entry: Entry }
  | { kind: "elsewhere"; entry: Entry; profile: ProfileName }
  | { kind: "broken"; candidates: Relink[]; classLeft: boolean };

export type Relink = { entry: Entry; text: string; time: string | null };

export function mentionResolver(
  profiles: readonly Profile[],
  activeName: ProfileName,
  dates: SemesterDates | null,
  today: Date,
): { status: (mention: MentionTarget) => MentionStatus } {
  const day = dayLookup(dates);
  const classes = classLookup(dates, today);
  const active = profiles.find((profile) => profile.name === activeName);
  const among = (mention: MentionTarget, profile: Profile, all: boolean): Entry[] =>
    isDays(mention)
      ? mention.days.flatMap((date) => day(profile, all, date)).sort(byDate)
      : classes(profile, all);
  return {
    status: (mention) => {
      const find = (profile: Profile, all: boolean) =>
        isOne(mention)
          ? day(profile, all, mention.days[0]).find((entry) => mentionMatches(mention, entry))
          : nextOf(
              among(mention, profile, all).filter((entry) => mentionMatches(mention, entry)),
              today,
            );
      if (active) {
        const on = find(active, false);
        if (on) return { kind: "ok", entry: on };
        const off = find(active, true);
        if (off) return { kind: "off", entry: off };
      }
      for (const profile of profiles) {
        if (profile === active) continue;
        const there = find(profile, true);
        if (there) return { kind: "elsewhere", entry: there, profile: profile.name };
      }
      const readings = labelReadings(mention.label);
      const sameNamed = (entry: Entry) => readings.some((parts) => sameName(entry.subject, parts));
      const classLeft = profiles.some((profile) => classIn(profile, mention.label) !== null);
      if (!isOne(mention)) {
        const named = new Map<string, Entry[]>();
        if (active) {
          for (const entry of among(mention, active, false)) {
            if (!sameNamed(entry)) continue;
            const label = mentionLabel(entry.subject);
            named.set(label, [...(named.get(label) ?? []), entry]);
          }
        }
        const candidates = [...named.values()]
          .map((entries) => relinked(mention, entries, today))
          .filter((one) => one !== null);
        return { kind: "broken", candidates, classLeft };
      }
      const exact = (entry: Entry) => Number(namesClass(mention.label, entry.subject));
      const candidates = active
        ? day(active, false, mention.days[0])
            .filter(sameNamed)
            .sort((a, b) => exact(b) - exact(a))
            .map((entry) => ({
              entry,
              text: mentionToken(entry),
              time: formatTime(entry.meeting.startTime),
            }))
        : [];
      return { kind: "broken", candidates, classLeft };
    },
  };
}

function relinked(mention: MentionTarget, entries: readonly Entry[], today: Date): Relink | null {
  const within = (target: MentionTarget) =>
    entries.filter((entry) => inSpan(target, entry.meeting));
  let target = mention;
  let found = within(target);
  if (found.length === 0) {
    found = within({ ...mention, time: null });
    const times = new Set(found.map((entry) => formatTime(entry.meeting.startTime)));
    target = { ...mention, time: times.size === 1 ? [...times][0] : null };
  }
  const entry = nextOf(found, today);
  return entry
    ? { entry, text: withLabel(target, mentionLabel(entry.subject)), time: target.time }
    : null;
}

export function followMentions(
  text: string,
  before: readonly Profile[],
  after: readonly Profile[],
  dates: SemesterDates | null,
  relinkIn: ProfileName | null,
): { text: string; moved: number; lost: number } {
  const dayBefore = dayLookup(dates);
  const dayAfter = dayLookup(dates);
  const find = (
    profile: Profile | undefined,
    day: ReturnType<typeof dayLookup>,
    mention: OneTarget,
  ) =>
    profile
      ? day(profile, true, mention.days[0]).find((one) => mentionMatches(mention, one))
      : undefined;
  const anywhere = (
    profiles: readonly Profile[],
    day: ReturnType<typeof dayLookup>,
    mention: OneTarget,
  ) => profiles.some((profile) => find(profile, day, mention));
  const editedBefore = before.find((profile) => profile.name === relinkIn);
  const editedAfter = after.find((profile) => profile.name === relinkIn);
  const stands = (
    profiles: readonly Profile[],
    day: ReturnType<typeof dayLookup>,
    mention: MentionTarget,
  ) =>
    profiles.some((profile) =>
      isDays(mention)
        ? mention.days.some((date) =>
            day(profile, true, date).some((one) => mentionMatches(mention, one)),
          )
        : classIn(profile, mention.label) !== null,
    );
  let next = text;
  let moved = 0;
  let lost = 0;
  const replace = (mention: Mention, token: string) => {
    next = next.slice(0, mention.start) + token + next.slice(mention.start + mention.text.length);
    moved++;
  };
  for (const mention of mentionsOfText(text).reverse()) {
    if (!isOne(mention)) {
      let label = mention.label;
      const was = classIn(editedBefore, label);
      if (editedBefore && editedAfter && was && !classIn(editedAfter, label)) {
        const successor = followedClass(was, editedAfter);
        if (successor) {
          label = labelLike(was.parts, successor);
          replace(mention, withLabel(mention, label));
        }
      }
      if (stands(before, dayBefore, mention) && !stands(after, dayAfter, { ...mention, label }))
        lost++;
      continue;
    }
    const was = find(editedBefore, dayBefore, mention);
    if (editedBefore && editedAfter && was && !find(editedAfter, dayAfter, mention)) {
      const successor = followed(editedBefore, was, editedAfter, dayAfter, mention);
      if (successor) {
        replace(mention, mentionToken(successor));
        continue;
      }
    }
    if (anywhere(before, dayBefore, mention) && !anywhere(after, dayAfter, mention)) lost++;
  }
  return { text: next, moved, lost };
}

function classIn(
  profile: Profile | undefined,
  label: string,
): { timetable: Timetable; index: number; parts: LabelParts } | null {
  if (!profile) return null;
  for (const timetable of profile.timetables) {
    const subjects = timetable.subjects.toSubjects();
    for (const [index, subject] of subjects.entries()) {
      const parts = fitting(label, subject);
      if (parts) return { timetable, index, parts };
    }
  }
  return null;
}

function followedClass(
  was: { timetable: Timetable; index: number },
  after: Profile,
): Subject | null {
  const now = after.timetables.find((one) => one.name === was.timetable.name);
  if (!now) return null;
  const subjects = now.subjects.toSubjects();
  const index = successorIndex(was.timetable.subjects.toSubjects(), subjects, was.index);
  return index === null ? null : subjects[index];
}

function followed(
  before: Profile,
  was: Entry,
  after: Profile,
  day: ReturnType<typeof dayLookup>,
  mention: OneTarget,
): Entry | null {
  const name = was.timetableName;
  const old = before.timetables.find((one) => one.name === name);
  const now = after.timetables.find((one) => one.name === name);
  if (!old || !now) return null;
  const index = successorIndex(old.subjects.toSubjects(), now.subjects.toSubjects(), was.index);
  if (index === null) return null;
  const blocks = day(after, true, mention.days[0]).filter(
    (entry) => entry.timetableName === name && entry.index === index,
  );
  return (
    blocks.find((entry) => formatTime(entry.meeting.startTime) === mention.time) ??
    (blocks.length === 1 ? blocks[0] : null)
  );
}

export function successorIndex(
  before: readonly Subject[],
  after: readonly Subject[],
  index: number,
): number | null {
  const taken = new Set<number>();
  const unmatched: number[] = [];
  before.forEach((subject, i) => {
    const j = after.findIndex((other, k) => !taken.has(k) && sameSubject(subject, other));
    if (j === -1) unmatched.push(i);
    else taken.add(j);
  });
  const fresh = after.map((_, k) => k).filter((k) => !taken.has(k));
  return unmatched.length === 1 && unmatched[0] === index && fresh.length === 1 ? fresh[0] : null;
}

export type Series = {
  key: string;
  entry: Entry;
  dates: Entry[];
};

export function pickerRange(
  timetables: readonly Timetable[],
  dates: SemesterDates | null,
  today: Date,
): DateRange {
  const lecture = lectureRange(dates);
  let start = lecture?.start ?? addWeeks(today, -8);
  let end = lecture?.end ?? addWeeks(today, 26);
  for (const timetable of timetables) {
    for (const { subject } of enabledSubjects(timetable)) {
      if (subject.repeat.type !== "I") continue;
      for (const { date } of subject.repeat.dates) {
        if (!isClassDate(date)) continue;
        const day = parseISO(date);
        if (day < start) start = day;
        if (day > end) end = day;
      }
    }
  }
  return { start, end };
}

export function seriesIn(
  timetables: readonly Timetable[],
  dates: SemesterDates | null,
  range: DateRange,
): Series[] {
  const found = new Map<string, Series>();
  for (
    let week = startOfISOWeek(range.start);
    !isAfter(week, range.end);
    week = addWeeks(week, 1)
  ) {
    for (const entry of weekEntries(timetables, week, eventsForWeek(dates, week))) {
      const { date, day, startTime } = entry.meeting;
      if (date === null) continue;
      const key = `${entry.timetableName}/${entry.index}/${day}/${formatTime(startTime)}`;
      const series = found.get(key);
      if (series) series.dates.push(entry);
      else found.set(key, { key, entry, dates: [entry] });
    }
  }
  return [...found.values()].sort(
    (a, b) =>
      DAYS.indexOf(a.entry.meeting.day) - DAYS.indexOf(b.entry.meeting.day) ||
      minutesOf(a.entry.meeting.startTime) - minutesOf(b.entry.meeting.startTime) ||
      a.entry.subject.name.localeCompare(b.entry.subject.name),
  );
}

export type MentionQuery = {
  words: string[];
  date: string | null;
  weekday: Day | null;
  week: number | null;
  group: string | null;
};

const WEEKDAYS: Record<string, Day> = {
  mo: Day.Monday,
  mon: Day.Monday,
  montag: Day.Monday,
  monday: Day.Monday,
  di: Day.Tuesday,
  tue: Day.Tuesday,
  dienstag: Day.Tuesday,
  tuesday: Day.Tuesday,
  mi: Day.Wednesday,
  wed: Day.Wednesday,
  mittwoch: Day.Wednesday,
  wednesday: Day.Wednesday,
  do: Day.Thursday,
  thu: Day.Thursday,
  donnerstag: Day.Thursday,
  thursday: Day.Thursday,
  fr: Day.Friday,
  fri: Day.Friday,
  freitag: Day.Friday,
  friday: Day.Friday,
};

export function parseMentionQuery(query: string, today: Date): MentionQuery {
  const parsed: MentionQuery = { words: [], date: null, weekday: null, week: null, group: null };
  for (const token of query.toLowerCase().split(/\s+/).filter(Boolean)) {
    const date = /^(\d{1,2})\.(\d{1,2})(\.?)(\d{4})?$/.exec(token);
    const week = /^(?:kw|cw)(\d{1,2})$/.exec(token);
    const found = date && dateOf(today, Number(date[1]), Number(date[2]) - 1, date[4]);
    if (date && found) {
      parsed.date = isoDay(found);
      parsed.group = !date[3] && !date[4] && parseGroupName(token) !== null ? token : null;
    } else if (token === "heute" || token === "today") {
      parsed.date = isoDay(today);
      parsed.group = null;
    } else if (token === "morgen" || token === "tomorrow") {
      parsed.date = isoDay(addDays(today, 1));
      parsed.group = null;
    } else if (week) {
      parsed.week = Number(week[1]);
    } else if (token in WEEKDAYS) {
      parsed.weekday = WEEKDAYS[token];
    } else {
      parsed.words.push(token);
    }
  }
  return parsed;
}

function dateOf(today: Date, day: number, month: number, year: string | undefined): Date | null {
  return year ? realDate(Number(year), month, day) : nearestDate(today, month, day);
}

function realDate(year: number, month: number, day: number): Date | null {
  const date = new Date(year, month, day);
  return date.getMonth() === month && date.getDate() === day ? date : null;
}

function nearestDate(today: Date, month: number, day: number): Date | null {
  const year = today.getFullYear();
  return [year - 1, year, year + 1]
    .map((one) => realDate(one, month, day))
    .filter((one) => one !== null)
    .reduce<Date | null>(
      (best, one) =>
        best === null ||
        Math.abs(one.getTime() - today.getTime()) < Math.abs(best.getTime() - today.getTime())
          ? one
          : best,
      null,
    );
}

export type PickerRow = {
  series: Series;
  entry: Entry;
  exact: boolean;
};

export function pickerRows(
  series: readonly Series[],
  query: MentionQuery,
  haystack: (entry: Entry) => string,
  today: Date,
): PickerRow[] {
  const from = isoDay(today);
  return series.flatMap((one): PickerRow[] => {
    const text = haystack(one.entry).toLowerCase();
    if (!query.words.every((word) => text.includes(word))) return [];
    const date =
      query.group !== null && text.split(/\s+/).includes(query.group) ? null : query.date;
    if (date !== null || query.week !== null) {
      return one.dates
        .filter(({ meeting }) =>
          date !== null
            ? meeting.date === date
            : isoWeek(parseISO(meeting.date!)) === query.week &&
              (query.weekday === null || meeting.day === query.weekday),
        )
        .map((entry) => ({ series: one, entry, exact: true }));
    }
    if (query.weekday !== null && one.entry.meeting.day !== query.weekday) return [];
    return [
      {
        series: one,
        entry: one.dates.find(({ meeting }) => meeting.date! >= from) ?? one.dates.at(-1)!,
        exact: false,
      },
    ];
  });
}

export type PickerState = {
  query: string;
  shown: string | null;
  picked: ReadonlyMap<string, Entry>;
};

export const EMPTY_PICKER: PickerState = { query: "", shown: null, picked: new Map() };

export function pickKey(entry: Entry): string {
  return `${entry.key}@${entry.meeting.date}`;
}

export function datesByLabel(series: readonly Series[]): Map<string, Entry[]> {
  const found = new Map<string, Entry[]>();
  for (const one of series) {
    const label = mentionLabel(one.entry.subject);
    found.set(label, [...(found.get(label) ?? []), ...one.dates]);
  }
  for (const dates of found.values()) dates.sort(byDate);
  return found;
}

export function pickedTokens(picked: readonly Entry[], series: readonly Series[]): string[] {
  const keys = new Set(picked.map(pickKey));
  const tokens: string[] = [];
  for (const [label, all] of datesByLabel(series)) {
    const mine = all.filter((entry) => keys.has(pickKey(entry)));
    if (mine.length === 0) continue;
    if (mine.length === 1) tokens.push(mentionToken(mine[0]));
    else if (mine.length === all.length) tokens.push(classToken(mine[0].subject));
    else {
      const days = new Set(mine.map((entry) => entry.meeting.date!));
      const times = [...new Set(mine.map((entry) => formatTime(entry.meeting.startTime)))];
      const at = (time: string) => mine.filter((one) => formatTime(one.meeting.startTime) === time);
      const daysSuffice = all.every(
        (entry) => !days.has(entry.meeting.date!) || keys.has(pickKey(entry)),
      );
      if (times.length > 1 && daysSuffice) tokens.push(`@[${[...days, label].join(" ")}]`);
      else tokens.push(...times.map((time) => timeToken(at(time), time, label)));
    }
  }
  return tokens;
}

function timeToken(entries: readonly Entry[], time: string, label: string): string {
  const days = new Set(entries.map((entry) => entry.meeting.date!));
  return `@[${[...days, time, label].join(" ")}]`;
}

export function severalADay(dates: readonly Entry[]): boolean {
  return new Set(dates.map((entry) => entry.meeting.date)).size < dates.length;
}

export function isPast(date: string, today: Date): boolean {
  return date < isoDay(today);
}

export function dayOfDate(date: string): Day {
  return dayOf(parseISO(date));
}
