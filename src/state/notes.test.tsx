import { createRoot, createSignal, flush } from "solid-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { Moment } from "~/lib/days";
import type { Lesson } from "~/lib/model/lesson";
import type { Profile } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { withoutReturns } from "~/lib/notes/returns";
import { toast } from "~/lib/ohmtools/toasts";
import { NOTES } from "~/lib/storage";

import { chooseLanguage } from "./language";
import { createNotes } from "./notes";
import { createPlan } from "./plan";
import { createStored } from "./stored";

vi.mock("~/lib/ohmtools/toasts", () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
  }),
}));

const SEMESTER: Semester = {
  year: 2026,
  lectureStart: "2026-10-01",
  lectureEnd: "2027-01-22",
  events: [],
};
const NOW: Moment = { day: "2026-10-21", minutes: 540 };

const lesson = (name: string, start: number): Lesson => ({
  name,
  kinds: ["SU"],
  isOnDemand: false,
  when: {
    rhythm: "A",
    column: "monday",
    start,
    end: start + 90,
    room: "",
    lecturer: "",
  },
});
const profile = (...lessons: Lesson[]): Profile => ({
  name: "Plan A",
  isLocked: false,
  timetables: [
    {
      name: "BEI3",
      origin: { kind: "local" },
      rejected: [],
      entries: lessons.map((lesson) => ({ lesson, isOn: true })),
    },
  ],
});

const EARLY = profile(lesson("MA3", 480));
const LATE = profile(lesson("MA3", 600));
const LINK = "@[2026-10-26 08:00 MA3 SU]";

let dispose = () => {};
beforeEach(() => {
  localStorage.clear();
  chooseLanguage("de");
});
afterEach(() => {
  dispose();
  vi.clearAllMocks();
});

const asAnotherTab = (text: string) => {
  localStorage.setItem(NOTES.key, NOTES.write(text));
  dispatchEvent(new StorageEvent("storage", { key: NOTES.key }));
  flush();
};
const stored = () => NOTES.read(localStorage.getItem(NOTES.key));

function start(text = "") {
  if (text) localStorage.setItem(NOTES.key, NOTES.write(text));
  return createRoot((end) => {
    dispose = end;
    const [open, setOpen] = createSignal(EARLY);
    const [semester] = createSignal<Semester | null>(SEMESTER);
    const [now, setNow] = createSignal(NOW);
    const [panel, setPanel] = createSignal(false);
    const lit = vi.fn();
    const plan = createPlan({
      now,
      semester,
      timetables: () => open().timetables,
    });
    const notes = createNotes({
      now,
      dates: { value: semester },
      notes: createStored({
        ...NOTES,
        read: (text) => withoutReturns(NOTES.read(text)),
      }),
      profiles: { open, all: () => [open()] } as never,
      plan,
      open: {
        panels: {
          show: () => void setPanel(true),
          hide: () => void setPanel(false),
        },
      } as never,
      light: lit,
    });
    flush();
    /** The class at another time, or gone */
    const edit = (next: Profile) => {
      const before = [open()];
      setOpen(next);
      flush();
      return before;
    };
    return { notes, plan, edit, lit, panel, setNow };
  });
}

/** The class at eight on the Monday after */
const meetingOf = ({ plan }: ReturnType<typeof start>) => {
  plan.goTo({ week: "2026-10-26" });
  flush();
  return plan.grid().columns.monday[0];
};

it("line ends of Windows count as one, stored is what was there until something changes", () => {
  const { notes } = start("eins\r\nzwei");
  expect(notes.text()).toBe("eins\nzwei");
  expect(stored()).toBe("eins\r\nzwei");
  notes.change((now) => `${now}!`);
  expect(stored()).toBe("eins\nzwei!");
});

it("what another tab writes is there at once", () => {
  const { notes } = start("eins");
  asAnotherTab("zwei");
  expect(notes.text()).toBe("zwei");
});

it("links follow a class, and the undo gives back the links alone", () => {
  const { notes, edit } = start(`Blatt ${LINK}`);
  notes.follow(edit(LATE), "Plan A");
  expect(stored()).toBe("Blatt @[2026-10-26 10:00 MA3 SU]");
  const [text, options] = vi.mocked(toast.success).mock.lastCall!;
  expect(text).toBe("1 Link in den Notizen angepasst.");
  expect(options?.description).toBeUndefined();
  (options!.action as unknown as { onAction: () => void }).onAction();
  expect(stored()).toBe(`Blatt ${LINK}`);
  expect(toast).not.toHaveBeenCalled();
});

it("an undo of the links goes over nothing that was written since", () => {
  const { notes, edit } = start(LINK);
  notes.follow(edit(LATE), "Plan A");
  asAnotherTab("anders");
  const [, options] = vi.mocked(toast.success).mock.lastCall!;
  (options!.action as unknown as { onAction: () => void }).onAction();
  expect(stored()).toBe("anders");
  expect(toast).toHaveBeenCalledWith(
    expect.stringMatching(/^Lässt sich nicht mehr rückgängig machen/),
  );
});

it("a class that is deleted is said by who deletes it, one that an edit loses by the notes", () => {
  const { notes, edit } = start(`${LINK} @[MA3]`);
  const before = edit(profile());
  expect(notes.lostSince(before)).toBe(
    "2 Links in den Notizen zeigen jetzt ins Leere.",
  );
  notes.follow(before, "Plan A");
  expect(toast.warning).toHaveBeenCalledWith(
    "2 Links in den Notizen zeigen jetzt ins Leere.",
  );
  expect(toast.success).not.toHaveBeenCalled();
  expect(notes.lostSince([EARLY].slice(1))).toBeUndefined();
});

it("a class can be mentioned once, in the week and with a date", () => {
  const app = start("Anfang");
  const { notes, plan, panel } = app;
  const meeting = meetingOf(app);
  const answer = vi.fn();
  notes.answerWith(answer);
  expect(notes.canMention(meeting)).toBe(true);
  notes.mention(meeting);
  expect(panel()).toBe(true);
  expect(answer).toHaveBeenCalledWith({
    kind: "insert",
    edit: { from: 6, to: 6, text: `\n- [ ] ${LINK} `, caret: 40 },
  });
  notes.change(() => LINK);
  flush();
  expect(notes.canMention(meeting)).toBe(false);
  expect(notes.isMentioned()(meeting)).toBe(true);
  notes.change(() => "");
  plan.goTo({ view: "general" });
  flush();
  expect(notes.canMention(plan.grid().columns.monday[0])).toBe(false);
});

it("a link leads the grid to its week and lights its classes up for a while", () => {
  vi.useFakeTimers();
  const { notes, plan, lit } = start(LINK);
  const [link] = notes
    .lines()[0]
    .pieces.flatMap((piece) => (piece.kind === "class" ? piece.link : []));
  const lead = notes.leadOf(link);
  if (lead.kind !== "found") throw new Error(lead.kind);
  notes.show(link, lead);
  flush();
  expect(plan.week()).toBe("2026-10-26");
  const [some] = lit.mock.lastCall!;
  expect(some(plan.grid().columns.monday[0])).toBe(true);
  vi.advanceTimersByTime(1600);
  expect(lit).toHaveBeenLastCalledWith();
  vi.useRealTimers();
});

it("where a link leads is asked again on another day, with other classes", () => {
  const { notes, edit, setNow } = start("@[MA3]");
  const day = () => {
    const [piece] = notes.lines()[0].pieces;
    const lead = piece.kind === "class" ? notes.leadOf(piece.link) : undefined;
    return lead?.kind === "found" ? lead.date.day : lead?.kind;
  };
  expect(day()).toBe("2026-10-26");
  setNow({ day: "2026-10-27", minutes: 0 });
  flush();
  expect(day()).toBe("2026-11-02");
  edit(profile());
  expect(day()).toBe("gone");
});
