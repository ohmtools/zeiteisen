import { parseISO } from "date-fns";
import { m } from "@/i18n";
import {
  isOne,
  mentionLabel,
  namesClass,
  type MentionStatus,
  type MentionTarget,
  type Relink,
} from "@/lib/mentions";
import { groupName } from "@/lib/primitives/group";
import { formatTime } from "@/lib/primitives/subject";
import { dayDateLabel, shortDate } from "@/lib/subjects";

// The dates a link to several names, "" for one to every one of a class.
export function mentionDates({ days, from, until, time }: MentionTarget): string {
  const sorted = [...days].sort();
  const day = (date: string) => (days.length > 1 ? shortDate(parseISO(date)) : dayDateLabel(date));
  const span = spanText(from, until);
  const dates = [...sorted.slice(0, 2).map(day), ...(days.length > 2 ? ["…"] : []), ...span];
  return [dates.join(", "), time].filter(Boolean).join(" ");
}

// Until before from: both ends stay open, the time between them is left out.
function spanText(from: string | null, until: string | null): string[] {
  if (from !== null && until !== null && from <= until) {
    return [`${dayDateLabel(from)}–${dayDateLabel(until)}`];
  }
  return [
    ...(until === null ? [] : [m.mention_until({ date: dayDateLabel(until) })]),
    ...(from === null ? [] : [m.mention_from({ date: dayDateLabel(from) })]),
  ];
}

type Unlinked = Exclude<MentionStatus, { kind: "ok" }>;

export function noticeOf(
  mention: MentionTarget,
  status: Unlinked,
): { title: string; text: string } {
  const { label } = mention;
  if (status.kind === "off") {
    return { title: m.mention_off_title(), text: m.mention_off_text({ label }) };
  }
  if (status.kind === "elsewhere") {
    return {
      title: m.mention_elsewhere_title(),
      text: m.mention_elsewhere_text({ label, profile: status.profile }),
    };
  }
  if (isOne(mention)) {
    const date = dayDateLabel(mention.days[0]);
    const moved = status.candidates.find(({ entry }) => namesClass(label, entry.subject));
    return {
      title: m.mention_broken_title(),
      text: moved
        ? m.mention_moved_text({
            date,
            label,
            time: formatTime(moved.entry.meeting.startTime),
            old: mention.time,
          })
        : m.mention_broken_text({ date }),
    };
  }
  return status.classLeft
    ? { title: m.mention_dates_broken_title(), text: m.mention_dates_broken_text({ label }) }
    : { title: m.mention_class_broken_title(), text: m.mention_class_broken_text({ label }) };
}

// What a broken link can be linked to instead, each text once where it is for one Termin.
export function relinksOf(
  mention: MentionTarget,
  candidates: readonly Relink[],
): { text: string; detail: string }[] {
  if (!isOne(mention)) {
    return candidates.map(({ entry, text, time }) => ({
      text,
      detail: [mentionLabel(entry.subject), time].filter(Boolean).join(" "),
    }));
  }
  return [...new Map(candidates.map((one) => [one.text, one])).values()].map(({ entry, text }) => {
    const { kind, group } = entry.subject;
    const named = [kind.join(", "), group && groupName(group), formatTime(entry.meeting.startTime)];
    return { text, detail: named.filter(Boolean).join(" ") };
  });
}
