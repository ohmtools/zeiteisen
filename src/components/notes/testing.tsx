import { render } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { afterEach, beforeEach, expect, vi } from "vitest";
import { page } from "vitest/browser";

import { AppShell } from "~/components/ohmtools/app-shell";
// They come late in the app; here not within the time of a test.
import "~/components/ohmtools/popup-popover-parts";
import { lesson, timetable } from "~/lib/model/testing";
import type { Profile } from "~/lib/model/profile";
import { emptyProfile } from "~/lib/profiles/held";
import { CATALOG_MODE, DATES, NOTES, PROFILES } from "~/lib/storage";
import { type App, AppContext, createApp } from "~/state/app";
import { chooseLanguage } from "~/state/language";
import { createLater, LaterContext } from "~/state/later";
import type { Notes } from "~/state/notes";
import { NotesPanel } from "./notes-panel";
import "./popups";

/** A Wednesday in calendar week 43 */
const WEDNESDAY = new Date(2026, 9, 21, 10, 0, 20);

export const onWednesday = () => {
  beforeEach(() =>
    vi.useFakeTimers({ now: WEDNESDAY, toFake: ["Date", "Temporal"] }),
  );
  afterEach(() => vi.useRealTimers());
};

export const frames = () =>
  new Promise((shown) =>
    requestAnimationFrame(() => requestAnimationFrame(shown)),
  );

export const profile = (
  name: string,
  ...lessons: ReturnType<typeof lesson>[]
): Profile => ({
  ...emptyProfile(name),
  timetables: [timetable("A", lessons)],
});

interface Given {
  size?: readonly [width: number, height: number];
  /** The first is shown. */
  profiles?: Profile[];
}

/** The panel with these notes; it is open. */
export async function openNotes(text: string, given: Given = {}) {
  const {
    size = [1440, 900],
    profiles = [profile("Plan A", lesson("MA3", { column: "thursday" }))],
  } = given;
  await page.viewport(...size);
  localStorage.clear();
  localStorage.setItem(PROFILES.key, PROFILES.write(profiles));
  localStorage.setItem(
    DATES.key,
    DATES.write({
      year: 2026,
      lectureStart: "2026-10-01",
      lectureEnd: "2027-01-22",
      events: [],
    }),
  );
  localStorage.setItem(CATALOG_MODE.key, CATALOG_MODE.write("ignore"));
  localStorage.setItem(NOTES.key, NOTES.write(text));
  chooseLanguage("de");
  let app!: App;
  let notes!: Notes;
  render(() => {
    app = createApp();
    const later = createLater(app);
    notes = later.notes;
    return (
      <AppContext value={app}>
        <AppShell locale="de" title="Zeiteisen" brand="Zeiteisen">
          <LaterContext value={later}>
            <NotesPanel />
          </LaterContext>
        </AppShell>
      </AppContext>
    );
  });
  app.open.panels.show("notes", { still: true });
  await expect
    .element(page.getByRole("textbox", { name: "Notizen" }))
    .toBeVisible();
  await frames();
  return notes;
}

/** The face of the notes that is shown */
export const face = () =>
  page.getByRole("textbox", { name: "Notizen" }).element() as HTMLElement;
export const area = () => {
  const shown = face();
  if (!(shown instanceof HTMLTextAreaElement)) throw new Error("it is read");
  return shown;
};
export const stored = () => NOTES.read(localStorage.getItem(NOTES.key));

/** `flush` is left to the test: changes may come before the last one is shown. */
export function writeInAnotherTab(text: string) {
  localStorage.setItem(NOTES.key, NOTES.write(text));
  dispatchEvent(new StorageEvent("storage", { key: NOTES.key }));
}

/** The text is being written, with this place marked. */
export function writeAt(notes: Notes, from: number, to = from) {
  notes.ask({ kind: "write" });
  flush();
  area().setSelectionRange(from, to);
}
