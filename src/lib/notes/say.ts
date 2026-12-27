import type { Day } from "~/lib/days";
import type { Say, Values } from "~/lib/language";
import { writtenGroup } from "~/lib/model/groups";
import type { Kind } from "~/lib/model/lesson";
import type texts from "~/lib/texts/notes.json";
import { dateText, dateWithDay } from "~/lib/time/labels";
import type { SayTime } from "~/lib/time/say";
import type { Lead } from "./leads";
import type { ClassLink } from "./link";
import { isEveryDate, isOneDate, isPast } from "./means";

type NotesText = keyof typeof texts;

export interface SayNotes {
  notes: Say<typeof texts>;
  time: SayTime;
}

/** "26.10., 2.11., … 08:00", "ab Mo 2.11.", "Mo 12.10.–Mo 26.10."; `most`: how many days are named */
function datesText(
  { days, since, until, time }: ClassLink,
  say: SayNotes,
  most = Infinity,
) {
  const date = (day: Day) => dateWithDay(day, say.time);
  const from = since && say.notes("fromDay", { date: date(since) });
  const to = until && say.notes("untilDay", { date: date(until) });
  const span =
    since && until
      ? since <= until
        ? `${date(since)}–${date(until)}`
        : `${to}, ${from}`
      : (from ?? to);
  const single =
    days.length === 1
      ? [date(days[0])]
      : days.slice(0, most).map((day) => dateText(day, say.time));
  return [
    [...single, days.length > most && "…", span].filter(Boolean).join(", "),
    time,
  ]
    .filter(Boolean)
    .join(" ");
}

/** What the text shows of a link to a class */
export interface Chip {
  name: string;
  /** Those of the link; none for a link that leads nowhere here: its label is the name. */
  kinds: Kind[];
  group?: string;
  /** Not one date, but every or several */
  isRepeated: boolean;
  dates: string;
  isPast: boolean;
}

export function chipOf(
  link: ClassLink,
  lead: Lead,
  today: Day,
  say: SayNotes,
): Chip {
  const isOne = isOneDate(link);
  const shared = {
    isRepeated: !isOne,
    // A single date says no time: the class has one there.
    dates: datesText(isOne ? { ...link, time: undefined } : link, say, 2),
    isPast: isPast(link, today),
  };
  if (lead.kind !== "found") return { ...shared, name: link.label, kinds: [] };
  const { name, kinds, group } = isOne ? lead.held.lesson : lead.label;
  return {
    ...shared,
    name,
    kinds,
    ...(group && !isOne && { group: writtenGroup(group) }),
  };
}

/** What stays if somebody wants no link: "MA3 Ue 2.1, Di 27.10. 10:00" */
export const textInstead = (link: ClassLink, say: SayNotes) =>
  isEveryDate(link) ? link.label : `${link.label}, ${datesText(link, say)}`;

/** What the popup says of a link that is not found; the title describes the link, too. */
export function noticeOf(
  { label, days, time }: ClassLink,
  lead: Exclude<Lead, { kind: "found" }>,
  say: SayNotes,
): { title: string; text: string } {
  const said = (
    title: NotesText,
    text: NotesText,
    values: Values = { label },
  ) => ({ title: say.notes(title), text: say.notes(text, values) });
  if (lead.kind === "off") return said("switchedOffTitle", "switchedOffText");
  if (lead.kind === "elsewhere")
    return said("otherProfileTitle", "otherProfileText", {
      label,
      profile: lead.profile,
    });
  if (lead.kind === "outside")
    return said("outsideTitle", "outsideText", {
      from: dateText(lead.period.lectureStart, say.time),
      to: dateText(lead.period.lectureEnd, say.time),
    });
  if (lead.why === "noDateFits")
    return said("noDateFitsTitle", "noDateFitsText");
  if (lead.why === "noClass")
    return said("subjectGoneTitle", "subjectGoneText");
  const date = dateWithDay(days[0], say.time);
  return lead.why === "moved"
    ? said("goneTitle", "movedText", {
        date,
        label,
        time: lead.time!,
        old: time!,
      })
    : said("goneTitle", "goneText", { date });
}
