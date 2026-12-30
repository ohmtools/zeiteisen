import { createRoot, createSignal, flush } from "solid-js";
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from "vitest";

import type { Moment } from "~/lib/days";
import type { Lesson } from "~/lib/model/lesson";
import type { Profile } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { lesson, profile, SEMESTER, timetable } from "~/lib/model/testing";
import { withoutReturns } from "~/lib/notes/returns";
import { toast } from "~/lib/ohmtools/toasts";
import { NOTES } from "~/lib/storage";

import { closeTabs, refuse } from "./catalog.testing";
import { chooseLanguage } from "./language";
import { createNotes } from "./notes";
import { createPlan } from "./plan";
import { createStored } from "./stored";
import { hearStorage } from "./storage.testing";

vi.mock("~/lib/ohmtools/toasts", () => ({
  toast: Object.assign(vi.fn(), {
    success: vi.fn(),
    warning: vi.fn(),
    error: vi.fn(),
  }),
}));

const NOW: Moment = { day: "2026-10-21", minutes: 540 };

const planOf = (...lessons: Lesson[]) =>
  profile("Plan A", [timetable("BEI3", lessons)]);

const EARLY = planOf(lesson("MA3"));
const LATE = planOf(lesson("MA3", { times: "10:00-11:30" }));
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
  hearStorage(NOTES.key);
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
  expect(toast.warning).not.toHaveBeenCalled();
});

it("links that follow a class in this tab only are not told as done, and can be undone", () => {
  const { notes, edit } = start(LINK);
  onTestFinished(closeTabs);
  refuse(NOTES.key);
  notes.follow(edit(LATE), "Plan A");
  expect(notes.text()).toBe("@[2026-10-26 10:00 MA3 SU]");
  expect(toast.success).not.toHaveBeenCalled();
  const [text, options] = vi.mocked(toast).mock.lastCall!;
  expect(text).toBe("1 Link in den Notizen angepasst.");
  expect(options?.description).toBe(
    "Nur in diesem Tab geändert, nicht gespeichert.",
  );
  (options!.action as unknown as { onAction: () => void }).onAction();
  flush();
  expect(notes.text()).toBe(LINK);
});

it("an undo of the links goes over nothing that was written since", () => {
  const { notes, edit } = start(LINK);
  notes.follow(edit(LATE), "Plan A");
  asAnotherTab("anders");
  const [, options] = vi.mocked(toast.success).mock.lastCall!;
  (options!.action as unknown as { onAction: () => void }).onAction();
  expect(stored()).toBe("anders");
  expect(toast.warning).toHaveBeenCalledWith(
    expect.stringMatching(/^Lässt sich nicht mehr rückgängig machen/),
  );
});

it("a class that is deleted is said by who deletes it, one that an edit loses by the notes", () => {
  const { notes, edit } = start(`${LINK} @[MA3]`);
  const before = edit(planOf());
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

it("a link to the later one of two dates on a day leads a phone to where that one stands", () => {
  const twice = {
    ...lesson("SEM"),
    when: {
      rhythm: "I" as const,
      dates: ["14:00-16:00", "18:00-20:00"].flatMap((times) => {
        const { when } = lesson("SEM", { times, days: ["2026-10-30"] });
        return when.rhythm === "I" ? when.dates : [];
      }),
    },
  };
  const { notes, plan, edit } = start("@[2026-10-30 18:00 SEM SU]");
  edit(planOf(twice));
  const [piece] = notes.lines()[0].pieces;
  if (piece.kind !== "class") throw new Error(piece.kind);
  const lead = notes.leadOf(piece.link);
  if (lead.kind !== "found") throw new Error(lead.kind);
  expect(lead.date.start).toBe(18 * 60);
  notes.show(piece.link, lead);
  flush();
  expect(plan.week()).toBe("2026-10-26");
  // Outside the hours it stands under "Sonstige".
  expect(plan.column()).toBe("other");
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
  edit(planOf());
  expect(day()).toBe("gone");
});

it("notes that a file replaced can be brought back also where the browser refuses to store the file's", () => {
  const { notes } = start("eins");
  const refusal = refuse(NOTES.key);
  notes.replace("zwei", "notizen.txt");
  flush();
  refusal.mockRestore();
  const offers = [toast, toast.success, toast.warning, toast.error]
    .flatMap((say) => vi.mocked(say).mock.calls)
    .flatMap(([, options]) => options?.action ?? []);
  expect(offers).toHaveLength(1);
  offers[0].onAction?.({} as never, {} as never);
  flush();
  expect(notes.text()).toBe("eins");
});

it("a file that the browser refuses to store in place of the notes is not told as loaded", () => {
  const { notes } = start("eins");
  const refusal = refuse(NOTES.key);
  notes.replace("zwei", "notizen.txt");
  flush();
  expect(notes.text()).toBe("zwei");
  expect(stored()).toBe("eins");
  expect(toast.success).not.toHaveBeenCalled();
  refusal.mockRestore();
  notes.change((now) => `${now}!`);
});
