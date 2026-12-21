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
  labelParts,
  labelReadings,
  notesLines,
  TIME,
  type LabelParts,
  type MentionFields,
  type NotesLine,
  type NotesPiece,
} from "@/lib/notes";

// Links from the notes to a Termin: `@[2026-10-26 09:45 MA3 Ue 2.1]`, the
// date, the start time and the class (name, kinds, group) in words; or to
// every Termin of a class, `@[MA3 Ue 2.1]` (user request), which shows its
// next one. Readable
// in the text area, and when its Termin is gone the app can say what no
// longer fits (another time, switched off, in another profile). Plain text in
// `tt.notes.v1`, so the notes stay a string. Was a hash of the same fields
// (user decision, 2026-10-25: a hash tells nothing once it no longer fits).

// What a link points at (`MentionFields`): one Termin, a date and a time
// alone (the picker's); every Termin of the class, no date at all (the
// picker's "Every date"); else, typed by hand only, the Termine fitting the
// label on the days named, from / up to a day, or both.
export type MentionTarget = MentionFields;

export { labelParts };

// A link to one Termin.
type OneTarget = MentionTarget & { days: [string]; time: string; from: null; until: null };

export function isOne<T extends MentionTarget>(mention: T): mention is T & OneTarget {
  return (
    mention.days.length === 1 &&
    mention.time !== null &&
    mention.from === null &&
    mention.until === null
  );
}

// A link to every Termin of what its label names, whatever the date.
export function isEvery(mention: MentionTarget): boolean {
  return mention.days.length === 0 && mention.from === null && mention.until === null;
}

// The text of a link like `mention` (one Termin aside), naming `label`.
export function withLabel(mention: MentionTarget, label: string): string {
  const dates = [
    ...mention.days,
    mention.from && `${mention.from}+`,
    mention.until && `${mention.until}-`,
    mention.time,
  ];
  return `@[${[...dates, label].filter(Boolean).join(" ")}]`;
}

// Whether a block lies in a link's dates: any for every Termin; else one
// of the days named (at its time, if given), or in the span: from a day on,
// up to one, or between the two; from after up to (`@[2026-12-01+
// 2026-11-01- …]`) is the two ends, outside the gap. On a bound day the
// time bounds the start. The general view's blocks have no date.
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

// A link to days named alone, not from / up to one: those days are all it can
// stand for, wherever they lie.
function isDays(mention: MentionTarget): boolean {
  return mention.days.length > 0 && mention.from === null && mention.until === null;
}

// The last day a link can name, `null` when it runs on without end: past
// once that day is.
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

// A name as a label holds it: one space between words, nothing that would
// end the link early or read as its date or time ("Klausur 10h00").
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

// "MA3 SU,Ue 2.1": the class a link names, readable in the text area.
export function mentionLabel(subject: Subject): string {
  return [
    labelName(subject.name),
    kindLabel(subject.kind),
    subject.group ? groupName(subject.group) : null,
  ]
    .filter((part) => part !== null)
    .join(" ");
}

// The text a link to this Termin on its date is written as.
export function mentionToken(entry: Entry): string {
  return `@[${entry.meeting.date} ${formatTime(entry.meeting.startTime)} ${mentionLabel(entry.subject)}]`;
}

// The text a link to every Termin of this class is written as.
export function classToken(subject: Subject): string {
  return `@[${mentionLabel(subject)}]`;
}

// Whether the link points at this block: date, start, name, kinds, group; a
// link to every Termin at each block its label fits (the general view's
// too), a bound one at those in its span.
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

// Names compare in any case ("ma3" is "MA3"), like the kinds.
function sameName(subject: Subject, parts: LabelParts): boolean {
  return labelName(subject.name).toLowerCase() === parts.name.toLowerCase();
}

// Whether a label (in any order and case) names exactly this class.
export function namesClass(label: string, subject: Subject): boolean {
  return labelReadings(label).some((parts) => sameClass(parts, subject));
}

// The reading of a label (`labelReadings`) that fits this class, if one does.
function fitting(label: string, subject: Subject): LabelParts | undefined {
  return labelReadings(label).find((parts) => fits(parts, subject));
}

// The parts a label names, read the way that fits `subject` where one does:
// what a chip shows.
export function partsFor(label: string, subject: Subject): LabelParts | null {
  return fitting(label, subject) ?? labelReadings(label)[0] ?? null;
}

// A link to one Termin: the very class (its kinds in any order), no group
// being one too.
function sameClass(parts: LabelParts, subject: Subject) {
  return (
    sameName(subject, parts) &&
    parts.kinds !== null &&
    parts.kinds.length === subject.kind.length &&
    parts.kinds.every((kind) => subject.kind.includes(kind)) &&
    (subject.group ? groupName(subject.group) : "") === (parts.group ?? "")
  );
}

// A link to every Termin: the parts its label names, the others any, in any
// case. Kinds named are among the class's (user decision: `@[MA3 Ue]` takes
// "MA3 SU,Ue" too), a missing group is left open: `@[MA3]` every MA3,
// `@[MA3 Ue]` everything of MA3 with Ue, `@[MA3 2.1]` its group 2.1 of every
// kind (user request: typed by hand only, nowhere offered or explained in
// the app). The picker's whole labels follow the same rule.
function fits(parts: LabelParts, subject: Subject) {
  return (
    sameName(subject, parts) &&
    (parts.kinds === null || parts.kinds.every((kind) => subject.kind.includes(kind))) &&
    (parts.group === null ||
      (subject.group !== undefined && groupName(subject.group) === parts.group))
  );
}

// A label naming the same parts as `parts` for `subject`: where a link to
// every Termin goes when its class changes.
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
  // The line holding it, and the heading above that line ("" before any, and
  // for a link in a heading: its own line says it already).
  line: NotesLine;
  heading: string;
};

// Every link to a Termin in the notes, with its line and heading.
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

// A line as words: a link to a Termin by its label, the one starting at
// `skip` left out (the block's own details need not name the block).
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

// Every subject of a timetable switched on: where a link to a switched-off
// class is still found.
function allOn(timetable: Timetable): Timetable {
  return { ...timetable, subjects: timetable.subjects.withMappedExtra(() => ({ enabled: true })) };
}

// The blocks of a profile on a date, the switched-off ones too or not, each
// week built once.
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

// Every dated block of a profile, the switched-off ones too or not, in the
// days the picker offers (`pickerRange`), in order: where a link to every
// Termin of a class finds its next one. Built once per profile.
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

// Dated blocks in time order.
function byDate(a: Entry, b: Entry): number {
  return (
    a.meeting.date!.localeCompare(b.meeting.date!) ||
    minutesOf(a.meeting.startTime) - minutesOf(b.meeting.startTime)
  );
}

// The next block of those (today's included), else the last one.
export function nextOf(entries: readonly Entry[], today: Date): Entry | undefined {
  const from = isoDay(today);
  return entries.find(({ meeting }) => meeting.date! >= from) ?? entries.at(-1);
}

// What became of a link's Termin: in the active profile's grid (`ok`),
// switched off there (`off`), only in another profile (`elsewhere`), or
// nowhere (`broken`, with the active profile's blocks of the same name that
// day: the same class first, at another time). A link to every Termin of a
// class stands for its next one; broken, its candidates are the active
// grid's classes of that name, each by its next Termin the link can take.
// `classLeft`: a profile still has the class, only no Termin of it fits.
export type MentionStatus =
  | { kind: "ok"; entry: Entry }
  | { kind: "off"; entry: Entry }
  | { kind: "elsewhere"; entry: Entry; profile: ProfileName }
  | { kind: "broken"; candidates: Relink[]; classLeft: boolean };

// A block a red link can point at instead: the link's text then, and the
// start time in it, if any.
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
  // Where a link to several can find its next Termin: on the days it names,
  // else in the days the picker offers.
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

// A link to several, linked again to the class of `entries`: its dates stay,
// and its time where the class meets then, else the class's own (none when
// it has several, as the picker writes it). `null` when the class does not
// meet on those dates: that link would be as red.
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

// Links whose class changed with a profile change (an edit, a catalog
// update, a deletion): `before` and `after` are the profiles around it.
// A link to every Termin of a class (bound or not) looks for the class
// alone (any time, any date) and follows it as a class, its dates and time
// kept; one to days alone is lost once no Termin fits on those days, also
// when it followed.
// A link to the class in the profile edited (`relinkIn`) follows it where
// that is clear (the one subject that changed in its timetable, on the same
// date, at the same start or its only one that day), even when another
// profile still holds the class as it was. A link found somewhere before and
// nowhere after is counted `lost`. Switching off or another active profile
// changes nothing here: a link is looked for with every subject switched on.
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
  // Whether a link to several still stands for something.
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
  // From the end, so the offsets before each link still hold.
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

// Where a class a label names is in a profile, switched off or not, and the
// label's reading that names it.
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

// The subject a class became in its profile after the change.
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

// The block a link's class became in its profile after the change.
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

// Where the subject at `index` went: every subject equal on both sides pairs
// up; if what is left is this one and exactly one new subject, that is it.
// Anything less clear (several changed at once) follows nothing.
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

// One class at one weekday and time with every date it meets on: a row of
// the Termin picker.
export type Series = {
  key: string;
  // The first of its blocks: name, kinds, group, weekday, time.
  entry: Entry;
  dates: Entry[];
};

// The days the picker offers: the lecture period, widened to every listed
// date of the profile (exams) that can be meant (`isClassDate`); without dates
// eight weeks back and half a year on.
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

// Every class of the profile's grid in `range`, by weekday and time, each
// with its dates in order.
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

// What the picker's field narrows by: words (name, kind, group, room, …)
// and at most one day: a date ("9.11", "9.11.2026"), "heute" / "today",
// "morgen" / "tomorrow", a weekday ("mi", "wed") or a calendar week
// ("kw46", "cw46"). `group`: the date was typed like a group ("2.1", no
// dot after it, no year), so a class of that group reads it as its group.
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
    // "31.2" is no day: a word, not the 3rd of March.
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

// A typed date: with its year, else the nearest; `null` when there is no
// such day.
function dateOf(today: Date, day: number, month: number, year: string | undefined): Date | null {
  return year ? realDate(Number(year), month, day) : nearestDate(today, month, day);
}

// That day, `null` when it does not exist (`new Date` would roll 31.2. over
// into March).
function realDate(year: number, month: number, day: number): Date | null {
  const date = new Date(year, month, day);
  return date.getMonth() === month && date.getDate() === day ? date : null;
}

// "9.11" without a year: the 9.11. closest to today (last year's in
// January, next year's in December), of the three years those that have it.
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
  // The block a press links to: its next date, or the date the query named.
  entry: Entry;
  // The query named a day or a week: the row stands for that one date.
  exact: boolean;
};

// The picker's rows for `query`: a row per class whose words match, linking
// to its next date (today included); with a day or week in the query, a row
// per date of it instead. `haystack` gives what a class's words are matched
// against (names, kinds in the UI's language, group, room).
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
    // "2.1" is a day and a group: the classes of group 2.1 take it as theirs.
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

// A picked Termin: its block on its date (a block's key repeats weekly).
export function pickKey(entry: Entry): string {
  return `${entry.key}@${entry.meeting.date}`;
}

// The dates of every class in the picker by its label, in order: what "All"
// picks, and what tells a pick of all of them.
export function datesByLabel(series: readonly Series[]): Map<string, Entry[]> {
  const found = new Map<string, Entry[]>();
  for (const one of series) {
    const label = mentionLabel(one.entry.subject);
    found.set(label, [...(found.get(label) ?? []), ...one.dates]);
  }
  for (const dates of found.values()) dates.sort(byDate);
  return found;
}

// The links for the Termine picked, one per class (by label, in the
// picker's order): one Termin as ever (`@[date time label]`); every date
// of the class in the picker, more than one, as the class
// (`@[label]`); else its days (`@[day day … label]`), with the time when
// they share one.
export function pickedTokens(picked: readonly Entry[], series: readonly Series[]): string[] {
  const keys = new Set(picked.map(pickKey));
  const tokens: string[] = [];
  for (const [label, all] of datesByLabel(series)) {
    const mine = all.filter((entry) => keys.has(pickKey(entry)));
    if (mine.length === 0) continue;
    if (mine.length === 1) tokens.push(mentionToken(mine[0]));
    else if (mine.length === all.length) tokens.push(classToken(mine[0].subject));
    else {
      const days = [...new Set(mine.map((entry) => entry.meeting.date!))];
      const times = new Set(mine.map((entry) => formatTime(entry.meeting.startTime)));
      const time = times.size === 1 ? [...times] : [];
      tokens.push(`@[${[...days, ...time, label].join(" ")}]`);
    }
  }
  return tokens;
}

// Whether a date lies before today: past Termine are struck through.
export function isPast(date: string, today: Date): boolean {
  return date < isoDay(today);
}

// The weekday of an ISO date, for the grid's day.
export function dayOfDate(date: string): Day {
  return dayOf(parseISO(date));
}
