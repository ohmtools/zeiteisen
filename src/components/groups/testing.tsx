import type { JSX } from "@solidjs/web";
import { render } from "@solidjs/testing-library";
import { cdp, server } from "vitest/browser";

import { AppShell } from "~/components/ohmtools/app-shell";
// They come late in the app; here not within the time of a test.
import "~/components/ohmtools/popup-dialog-parts";
import "~/components/ui/toast";
import type { CatalogMode } from "~/lib/model/catalog";
import type { Group } from "~/lib/model/groups";
import type { Lesson } from "~/lib/model/lesson";
import type { Profile, Timetable } from "~/lib/model/profile";
import { emptyProfile } from "~/lib/profiles/held";
import { emptyTimetable } from "~/lib/profiles/steps";
import { CATALOG_MODE, PROFILES } from "~/lib/storage";
import { type App, AppContext, createApp } from "~/state/app";
import { chooseLanguage } from "~/state/language";
import { createLater, LaterContext } from "~/state/later";

/** Mondays, 08:00 to 09:30 */
export const classIn = (group?: Group, name = "MA3"): Lesson => ({
  name,
  kinds: ["Ue"],
  isOnDemand: false,
  ...(group && { group }),
  when: {
    rhythm: "A",
    column: "monday",
    start: 480,
    end: 570,
    room: "",
    lecturer: "",
  },
});

export const timetableOf = (name: string, lessons: Lesson[]): Timetable => ({
  ...emptyTimetable(name),
  entries: lessons.map((lesson) => ({ lesson, isOn: true })),
});

export const profileOf = (
  name: string,
  timetables: Timetable[] = [],
): Profile => ({ ...emptyProfile(name), timetables });

/** One part of the app, which works with these profiles and, unless told, no catalog */
export function renderApp(
  given: Profile[],
  part: () => JSX.Element,
  mode: CatalogMode = "ignore",
): App {
  localStorage.clear();
  localStorage.setItem(PROFILES.key, PROFILES.write(given));
  localStorage.setItem(CATALOG_MODE.key, CATALOG_MODE.write(mode));
  chooseLanguage("de");
  let app!: App;
  render(() => {
    app = createApp();
    return (
      <AppContext value={app}>
        <AppShell locale="de" title="Zeiteisen" brand="Zeiteisen">
          <LaterContext value={createLater(app)}>{part()}</LaterContext>
        </AppShell>
      </AppContext>
    );
  });
  return app;
}

/** Types “あ” with an input method into what has the focus; the Enter that ends it is no Enter of the page. */
export async function compose(): Promise<void> {
  const field = document.activeElement as HTMLInputElement;
  if (server.browser !== "chromium") {
    const enter = { key: "Enter", isComposing: true, bubbles: true };
    field.dispatchEvent(new KeyboardEvent("keydown", enter));
    // What it would have begun
    return new Promise((done) => setTimeout(done));
  }
  let isComposing = false;
  field.addEventListener("keydown", (event) => ({ isComposing } = event), {
    once: true,
  });
  const text = "あ";
  const enter = { key: "Enter", code: "Enter", windowsVirtualKeyCode: 229 };
  const { send } = cdp();
  await send("Input.imeSetComposition", {
    text,
    selectionStart: 1,
    selectionEnd: 1,
  });
  await send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...enter });
  await send("Input.insertText", { text });
  await send("Input.dispatchKeyEvent", { type: "keyUp", ...enter });
  if (!isComposing || !field.value.endsWith(text))
    throw new Error("nothing was composed");
}
