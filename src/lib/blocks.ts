import { m } from "@/i18n";
import { FIRST_HOUR, LAST_HOUR, stillShown, type Entry } from "@/lib/layout";
import { groupName } from "@/lib/primitives/group";
import { Day, minutesOf, type Time } from "@/lib/primitives/subject";
import { isoDay } from "@/lib/primitives/week";
import { dateLabel, dayName, timeRangeLabel } from "@/lib/subjects";

// Minutes of the day; `null` in the `other` column, which has no hours.
export type BlockPlace = { lane: number; lanes: number; start: number; end: number } | null;

const HOURS_IN_MINUTES = (LAST_HOUR - FIRST_HOUR) * 60;

export function placeStyle(place: NonNullable<BlockPlace>) {
  const start = place.start - FIRST_HOUR * 60;
  const length = Math.max(place.end - place.start, 15);
  const share = 100 / place.lanes;
  return {
    top: `calc(${(start / HOURS_IN_MINUTES) * 100}% + 1px)`,
    height: `calc(${(length / HOURS_IN_MINUTES) * 100}% - 2px)`,
    left: `calc(${place.lane * share}% + ${place.lane === 0 ? 2 : 1}px)`,
    right: `calc(${(place.lanes - place.lane - 1) * share}% + ${place.lane === place.lanes - 1 ? 2 : 1}px)`,
  };
}

// How far down the hours the clock is, 0 to 1; `null` outside of them.
export function shareOfHours(now: Date): number | null {
  const minutes = now.getHours() * 60 + now.getMinutes() - FIRST_HOUR * 60;
  return minutes < 0 || minutes > HOURS_IN_MINUTES ? null : minutes / HOURS_IN_MINUTES;
}

// Lines of text in a block of that length. Its padding and border take half a line
// and 4px; 0.01: at the hour floor the lines fit to the pixel.
export function rowsIn(minutes: number, hourPx: number, rem: number): number {
  return Math.floor(((minutes / 60) * hourPx - rem / 2 - 4) / rem + 0.01);
}

export function kindsLine({ subject }: Entry): string {
  const kinds = subject.kind.join(", ");
  return subject.group ? `${kinds} · ${groupName(subject.group)}` : kinds;
}

function datesText(dates: readonly string[]): string | null {
  if (dates.length === 0) return null;
  return dates.length === 1 ? dateLabel(dates[0]) : m.slot_dates({ count: dates.length });
}

// In the `other` column, where neither the column nor the hours say it.
export function whenLines({ meeting, dates }: Entry): string[] {
  const day = meeting.day === Day.other ? null : dayName(meeting.day);
  return [datesText(dates) ?? day, timeRangeLabel(meeting)].filter((part) => part !== null);
}

// What a screen reader says after the visible text. Its timetable, too: nothing
// visible names it.
export function spokenText(entry: Entry, inColumn: boolean, noted: boolean): string {
  const { meeting, dates, timetableName } = entry;
  return [
    ...(inColumn ? [datesText(dates) ?? dayName(meeting.day), timeRangeLabel(meeting)] : []),
    timetableName,
    ...(noted ? [m.block_noted()] : []),
  ].join(", ");
}

const timeOf = (minutes: number): Time => ({
  hour: Math.floor(minutes / 60),
  minute: minutes % 60,
});

export function collectedText(
  entries: readonly Entry[],
  { start, end }: { start: number; end: number },
  noted: boolean,
): string {
  const time = timeRangeLabel({ startTime: timeOf(start), endTime: timeOf(end) });
  const spoken = m.grid_collected({
    when: `${dayName(entries[0].meeting.day)}, ${time}`,
    subjects: entries.map((entry) => entry.subject.name).join(", "),
  });
  return noted ? `${spoken}, ${m.block_noted()}` : spoken;
}

// The last line says what does not fit ("+n"), or the kinds.
export function namesThatFit(
  entries: readonly Entry[],
  rows: number,
): { shown: readonly Entry[]; more: number } {
  const room = Math.max(1, rows - 1);
  const shown = entries.length <= room ? entries : entries.slice(0, Math.max(0, room - 1));
  return { shown, more: entries.length - shown.length };
}

export function runningNow({ meeting }: Entry, now: Date): boolean {
  const today = meeting.date === isoDay(now);
  const minutes = now.getHours() * 60 + now.getMinutes();
  return today && minutes >= minutesOf(meeting.startTime) && minutes < minutesOf(meeting.endTime);
}

export type PopupContent =
  | { kind: "details"; entry: Entry }
  | { kind: "list"; entries: readonly Entry[] };

// `gone`: nothing of it is in the grid any more. The content stays, for the closing
// animation. One left of several is still a list.
export function popupContent(
  opened: readonly Entry[],
  entries: readonly Entry[],
): { content: PopupContent; gone: boolean } {
  const left = stillShown(opened, entries);
  const shown = left.length > 0 ? left : opened;
  return {
    content:
      opened.length === 1 ? { kind: "details", entry: shown[0] } : { kind: "list", entries: shown },
    gone: left.length === 0,
  };
}
