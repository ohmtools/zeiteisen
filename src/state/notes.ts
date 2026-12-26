import { type Accessor, createMemo, flush, onCleanup, untrack } from "solid-js";

import { type Day, type Moment, mondayOf } from "~/lib/days";
import type { Meeting } from "~/lib/grid/grid";
import type { Profile } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { createDates } from "~/lib/notes/dates";
import { follow } from "~/lib/notes/follow";
import {
  type Edit,
  edited,
  hasRoom,
  insertMention,
  MOST,
} from "~/lib/notes/insert";
import { type Lead, leadOf } from "~/lib/notes/leads";
import { type ClassLink, labelOf, writtenLink } from "~/lib/notes/link";
import { isMeant, isOnScreen, meansAny, mentionsOf } from "~/lib/notes/marks";
import { classLinksIn, type Line, linesOf, startsOf } from "~/lib/notes/read";
import type { SayNotes } from "~/lib/notes/say";
import { currentStep } from "~/lib/ohmtools/steps";
import { toast } from "~/lib/ohmtools/toasts";
import groups from "~/lib/texts/groups.json";
import notes from "~/lib/texts/notes.json";
import time from "~/lib/texts/time.json";
import { clockText } from "~/lib/time/labels";
import { columnOf } from "~/lib/time/weeks";

import type { Some } from "./app";
import { language, textsOf } from "./language";
import type { Open } from "./open";
import type { Plan } from "./plan";
import type { Profiles } from "./profiles";
import type { Stored } from "./stored";

const text = textsOf(notes);
const undoText = textsOf(groups);

/** For all that `lib/notes/` says */
export const say: SayNotes = { notes: text, time: textsOf(time) };

/** "1.000.000" */
export const written = (count: number) => count.toLocaleString(language());

/** How long an undo is offered, and how long a class shines that a link leads to, in milliseconds */
const LONG = 8000;
const PULSE = 1600;

/** What the text shall do */
type Wish =
  /** The caret at the end */
  | { kind: "write" }
  | { kind: "insert"; edit: Edit }
  /** The line that begins at this place, without writing */
  | { kind: "show"; from: number };

export interface Shared {
  now: Accessor<Moment>;
  dates: Pick<Stored<Semester | null>, "value">;
  notes: Stored<string>;
  profiles: Pick<Profiles, "all" | "open">;
  plan: Pick<Plan, "view" | "column" | "grid" | "goTo">;
  open: Pick<Open, "panels">;
  light: (some?: Some) => void;
}

export function createNotes(app: Shared) {
  const { notes: stored, profiles, plan, open } = app;
  const lines = createMemo<Line[]>((before) => linesOf(stored.value(), before));
  const links = createMemo(() => classLinksIn(lines()));

  const today = createMemo<Day>(() => app.now().day);
  const dates = createMemo(() => createDates(app.dates.value(), today()));
  /** Kept until profiles, dates or the day change: links of lines that stay are the same objects. */
  const leads = createMemo(() => {
    const known = new WeakMap<ClassLink, Lead>();
    // Read here and not at the first link: what changes has to bring a new function.
    const now = [profiles.open(), profiles.all(), dates(), today()] as const;
    return (link: ClassLink) => {
      const lead = known.get(link) ?? leadOf(link, ...now);
      known.set(link, lead);
      return lead;
    };
  });

  let answer: ((wish: Wish) => void) | undefined;
  const ask = (wish: Wish) => {
    open.panels.show("notes", { still: true });
    flush();
    answer?.(wish);
  };

  const change = (next: (now: string) => string) => stored.change(next);
  /** Offers to go back to the text as it was, unless it has changed since. */
  const undo = (before: string, after: string) => ({
    label: undoText("undo"),
    onAction: () => {
      let isSame = false;
      change((now) => {
        isSame = now === after;
        return isSame ? before : now;
      });
      if (!isSame) toast(undoText("undoRefused"));
    },
  });

  let pulse: ReturnType<typeof setTimeout>;
  onCleanup(() => clearTimeout(pulse));

  /** Whether the notes may get so long; if not, a message says so. */
  function isFitting(edit: Edit) {
    const isFine = hasRoom(untrack(stored.value), edit);
    if (!isFine) toast.error(text("limitReached", { max: written(MOST) }));
    return isFine;
  }
  const linesAbout = (meeting: Meeting) =>
    mentionsOf(lines(), meeting, plan.view());

  return {
    text: stored.value,
    lines,
    today,
    dates,
    change,
    /** Of the line at this place, unless another tab has written there in between */
    changeLine: (place: number, line: Line, next: (text: string) => string) =>
      stored.change((now) => {
        const all = linesOf(now, lines());
        if (all[place] !== line) return now;
        const start = startsOf(all)[place];
        const { length } = line.text;
        return edited(now, {
          from: start,
          to: start + length,
          text: next(line.text),
        });
      }),
    /** Where a link leads */
    leadOf: (link: ClassLink) => leads()(link),

    /** Opens the panel for it. */
    ask,
    /** The text on the screen answers what is asked, until it goes. */
    answerWith(next: (wish: Wish) => void) {
      answer = next;
      return () => {
        if (answer === next) answer = undefined;
      };
    },

    isFitting,

    /** A file takes the place of the notes. */
    replace(next: string, file: string) {
      let before = "";
      change((now) => {
        before = now;
        return next;
      });
      toast.success(text("notesReplaced", { file }), {
        duration: LONG,
        action: before && before !== next ? undo(before, next) : undefined,
      });
    },

    /** Whether the notes link to it */
    isMentioned: createMemo(() => meansAny(links(), plan.view())),
    /** The lines that do */
    mentionsOf: linesAbout,
    /** A class with a date that they do not name yet */
    canMention: (meeting: Meeting) =>
      plan.view() === "week" &&
      meeting.dates.length > 0 &&
      !linesAbout(meeting).length,
    /** Begins a task about it, to write on there. */
    mention({ dates: [day], start, lesson }: Meeting) {
      const link = writtenLink({
        days: [day],
        time: clockText(start),
        label: labelOf(lesson),
      });
      const edit = insertMention(untrack(stored.value), link);
      if (isFitting(edit)) ask({ kind: "insert", edit });
    },

    /** The grid shows the class; on narrow and compact the panel goes. */
    show(link: ClassLink, lead: Extract<Lead, { kind: "found" }>) {
      if (currentStep() !== "wide") open.panels.hide("notes");
      const isNarrow = currentStep() === "narrow";
      const { day } = lead.date;
      const onScreen = () =>
        Object.values(plan.grid().columns)
          .flat()
          .filter(({ column }) => !isNarrow || column === plan.column());
      if (!isOnScreen(link, lead, onScreen(), plan.view())) {
        plan.goTo({ view: "week", week: mondayOf(day), column: columnOf(day) });
        flush();
        // Outside the hours it stands under "Sonstige".
        const { timetable, place } = lead.held;
        const block = Object.values(plan.grid().columns)
          .flat()
          .find(
            (meeting) =>
              meeting.timetable === timetable &&
              meeting.place === place &&
              meeting.dates.includes(day),
          );
        if (block) plan.goTo({ column: block.column });
      }
      const view = untrack(plan.view);
      app.light((meeting) => isMeant(link, meeting, view));
      clearTimeout(pulse);
      pulse = setTimeout(() => app.light(), PULSE);
    },

    /**
     * To call after a class of this profile was edited or its timetable updated, with all profiles as they
     * were before: the links go along, and a message says so.
     */
    follow(before: Profile[], profile: string) {
      flush();
      const change = { before, after: profiles.all(), editedIn: profile };
      let [old, moved, lost] = ["", 0, 0];
      stored.change((now) => {
        const followed = follow(now, change, dates());
        old = now;
        ({ moved, lost } = followed);
        return followed.text;
      });
      const lostText = lost ? text("linksLost", { count: lost }) : undefined;
      if (moved) {
        flush();
        toast.success(text("linksMoved", { count: moved }), {
          description: lostText,
          duration: LONG,
          action: undo(old, stored.value()),
        });
      } else if (lostText) toast.warning(lostText);
    },

    /**
     * To call after something was deleted, with all profiles as they were before: the line for your message
     * that counts the links which lead nowhere now, `undefined` if there are none.
     */
    lostSince(before: Profile[]): string | undefined {
      flush();
      const change = { before, after: profiles.all() };
      const { lost } = follow(stored.value(), change, dates());
      return lost ? text("linksLost", { count: lost }) : undefined;
    },
  };
}

export type Notes = ReturnType<typeof createNotes>;
