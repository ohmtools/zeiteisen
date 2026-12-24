import { parseISO } from "date-fns";
import { getLocale, m } from "@/i18n";
import type { Entry } from "@/lib/layout";
import {
  pickKey,
  type MentionQuery,
  type PickerRow,
  type PickerState,
  type Series,
} from "@/lib/mentions";
import { groupName } from "@/lib/primitives/group";
import type { Overrides } from "@/lib/primitives/overrides";
import { dayDateLabel, kindNames, subjectName } from "@/lib/subjects";

export function searchedText({ subject, meeting }: Entry, degrees: Overrides["degrees"]): string {
  return [
    subject.name,
    subjectName(subject.name, subject.degreeProgram, degrees),
    subject.kind.join(" "),
    kindNames(subject.kind),
    subject.group ? groupName(subject.group) : "",
    meeting.location,
    meeting.professor,
  ].join(" ");
}

export function withPicked(
  state: PickerState,
  entries: readonly Entry[],
  on: boolean,
): PickerState {
  const picked = new Map(state.picked);
  for (const entry of entries) {
    if (on) picked.set(pickKey(entry), entry);
    else picked.delete(pickKey(entry));
  }
  return { ...state, picked };
}

export function captionOf(
  series: readonly Series[],
  rows: readonly PickerRow[],
  { date, week }: MentionQuery,
): string {
  const count = rows.length;
  if (series.length === 0) return m.mention_empty();
  if (count === 0) return m.mention_none();
  if (date !== null && rows.every(({ entry }) => entry.meeting.date === date)) {
    return m.mention_on_date({ count, date: dayDateLabel(date) });
  }
  return week === null ? m.mention_next() : m.mention_in_week({ count, week: String(week) });
}

export function byMonth(dates: readonly Entry[]): { name: string; dates: Entry[] }[] {
  const month = new Intl.DateTimeFormat(getLocale(), { month: "short" });
  const months: { name: string; dates: Entry[] }[] = [];
  for (const one of dates) {
    const name = month.format(parseISO(one.meeting.date!));
    const last = months.at(-1);
    if (last?.name === name) last.dates.push(one);
    else months.push({ name, dates: [one] });
  }
  return months;
}
