import { flush } from "solid-js";
import { expect, onTestFinished } from "vitest";
import { page } from "vitest/browser";

import "~/components/late-parts.testing";
import { frames, renderApp } from "~/components/testing";
import type { Lesson } from "~/lib/model/lesson";
import type { Profile } from "~/lib/model/profile";
import { lesson, profile, SEMESTER, timetable } from "~/lib/model/testing";
import { NOTES } from "~/lib/storage";
import type { Notes } from "~/state/notes";
import { hearStorage } from "~/state/storage.testing";
import { NotesPanel } from "./notes-panel";
import "./popups";

export const planOf = (name: string, ...lessons: Lesson[]) =>
  profile(name, [timetable("A", lessons)]);

interface Given {
  size?: readonly [width: number, height: number];
  /** The first is shown. */
  profiles?: Profile[];
}

/** The panel with these notes; it is open. */
export async function openNotes(text: string, given: Given = {}) {
  const {
    size = [1440, 900],
    profiles = [planOf("Plan A", lesson("MA3", { column: "thursday" }))],
  } = given;
  await page.viewport(...size);
  const stored = { profiles, semester: SEMESTER, notes: text };
  const app = renderApp(stored, NotesPanel);
  app.open.panels.show("notes", { still: true });
  await expect
    .element(page.getByRole("textbox", { name: "Notizen" }))
    .toBeVisible();
  await frames();
  return app.later()!.notes;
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
  hearStorage(NOTES.key);
}

/** Somebody has set larger letters in the browser. */
export function withLetters(size: number) {
  const { style } = document.documentElement;
  style.fontSize = `${size}px`;
  onTestFinished(() => void (style.fontSize = ""));
}

/** The text is being written, with this place marked. */
export function writeAt(notes: Notes, from: number, to = from) {
  notes.ask({ kind: "write" });
  flush();
  area().setSelectionRange(from, to);
}
