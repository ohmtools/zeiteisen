import { type Day, isDay } from "~/lib/days";
import { type Group, readGroup, writtenGroup } from "~/lib/model/groups";
import { type Kind, KINDS, type Lesson } from "~/lib/model/lesson";
import { spelled as spelledName } from "~/lib/model/names";

/** What names a class: a `Lesson` is one, too. */
export type Label = Pick<Lesson, "name" | "kinds" | "group">;

/** What stands between the brackets of `@[2026-10-27 10:00 MA3 Ue 2.1]` */
export interface ClassLink {
  /** Sorted, none twice */
  days: Day[];
  /** `2026-10-27+`: from this day on */
  since?: Day;
  /** `2026-10-27-`: up to this day */
  until?: Day;
  /** `"10:00"`; nobody checks whether there is such a time. */
  time?: string;
  /** Name, kinds and group as they were typed */
  label: string;
  /** What the label can mean, one or two: a name may hold words that look like a kind or a group. */
  readings: Label[];
}

const DATE = /^(\d{4}-\d\d-\d\d)([+-]?)$/;
const TIME = /^\d?\d:\d\d$/;

const wordsOf = (text: string) => text.split(/\s+/).filter(Boolean);

function kindsIn(word: string): Kind[] | undefined {
  const kinds = word
    .split(",")
    .map((code) =>
      KINDS.find((kind) => kind.toLowerCase() === code.toLowerCase()),
    );
  return kinds.includes(undefined) ? undefined : (kinds as Kind[]);
}

/** Kinds and group wherever they stand */
function byShape(words: string[]): Label | undefined {
  const names: string[] = [];
  const kinds: Kind[] = [];
  const groups: Group[] = [];
  for (const word of words) {
    const group = readGroup(word);
    const some = kindsIn(word);
    if (group) groups.push(group);
    else if (some) kinds.push(...some);
    else names.push(word);
  }
  return groups.length > 1
    ? undefined
    : { name: names.join(" "), kinds, group: groups[0] };
}

/** The last word the group, the one before it the kinds */
function fromTheEnd(words: string[]): Label {
  const rest = [...words];
  const group = rest.length > 1 ? readGroup(rest.at(-1)!) : undefined;
  if (group) rest.pop();
  const kinds = rest.length > 1 ? kindsIn(rest.at(-1)!) : undefined;
  if (kinds) rest.pop();
  return { name: rest.join(" "), kinds: kinds ?? [], group };
}

/** `@[the slides]` is none: a name of several words needs a kind. */
const isLabel = (label: Label | undefined): label is Label =>
  !!label?.name && (label.kinds.length > 0 || !label.name.includes(" "));

/** [format] */
export function readLink(content: string): ClassLink | undefined {
  const days = new Set<Day>();
  const words: string[] = [];
  let since: Day | undefined;
  let until: Day | undefined;
  let time: string | undefined;
  for (const word of wordsOf(content)) {
    const [, day, sign] = DATE.exec(word) ?? [];
    if (day) {
      if (!isDay(day) || (sign === "+" && since) || (sign === "-" && until))
        return;
      if (sign === "+") since = day;
      else if (sign === "-") until = day;
      else days.add(day);
    } else if (TIME.test(word)) {
      if (time) return;
      time = word.padStart(5, "0");
    } else words.push(word);
  }
  const readings = [byShape(words), fromTheEnd(words)].filter(isLabel);
  if (!readings.length || (time && !days.size && !since && !until)) return;
  return {
    days: [...days].sort(),
    since,
    until,
    time,
    label: words.join(" "),
    readings,
  };
}

/** A name without what would end the link or be read as a date or a time */
const writtenName = (name: string) =>
  wordsOf(name.replace(/@\[|\]/g, " "))
    .map((word) =>
      DATE.test(word)
        ? word.replaceAll("-", "/")
        : TIME.test(word)
          ? word.replace(":", "h")
          : word,
    )
    .join(" ");

export const labelOf = ({ name, kinds, group }: Label) =>
  [writtenName(name), kinds.join(), group && writtenGroup(group)]
    .filter(Boolean)
    .join(" ");

/** [format] */
export const writtenLink = ({
  days,
  since,
  until,
  time,
  label,
}: Omit<ClassLink, "readings">) =>
  `@[${[...days, since && `${since}+`, until && `${until}-`, time, label]
    .filter(Boolean)
    .join(" ")}]`;

const SPELLED = new Map<string, string>();

/** Names of classes and in links are the same if this is. It is asked for each link and class, at every key. */
export function spelled(name: string) {
  let known = SPELLED.get(name);
  if (known === undefined)
    SPELLED.set(name, (known = spelledName(writtenName(name))));
  return known;
}
