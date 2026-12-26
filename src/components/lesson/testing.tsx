import { render } from "@solidjs/testing-library";

import { AppShell } from "~/components/ohmtools/app-shell";
import type { CatalogMode } from "~/lib/model/catalog";
import type { Lesson } from "~/lib/model/lesson";
import type { Profile, Timetable } from "~/lib/model/profile";
import { toast } from "~/lib/ohmtools/toasts";
import { CATALOG_MODE, PROFILES } from "~/lib/storage";
import { type App, AppContext, createApp } from "~/state/app";
import { chooseLanguage } from "~/state/language";
import { createLater, LaterContext } from "~/state/later";
// Fetched before the first test, not within its time
import "./lesson-dialogs";
import { LessonPopups } from "./lesson-popups";

/** Mondays, 08:00 to 09:30 */
export const lesson = (name: string, rest: Partial<Lesson> = {}): Lesson => ({
  name,
  kinds: ["SU"],
  isOnDemand: false,
  when: {
    rhythm: "A",
    column: "monday",
    start: 480,
    end: 570,
    room: "",
    lecturer: "",
  },
  ...rest,
});

export const timetable = (
  name: string,
  lessons: Lesson[],
  rest: Partial<Timetable> = {},
): Timetable => ({
  name,
  origin: { kind: "local" },
  rejected: [],
  entries: lessons.map((lesson) => ({ lesson, isOn: true })),
  ...rest,
});

export const profile = (timetables: Timetable[]): Profile => ({
  name: "Plan A",
  isLocked: false,
  timetables,
});

/** The dialogs of a class in an app with this profile, and a button that opens one */
export function renderDialogs(
  given: Profile,
  press: (app: App) => void,
  mode: CatalogMode = "ignore",
): App {
  // It would lie over the buttons.
  toast.dismiss();
  localStorage.clear();
  localStorage.setItem(PROFILES.key, PROFILES.write([given]));
  localStorage.setItem(CATALOG_MODE.key, CATALOG_MODE.write(mode));
  chooseLanguage("de");
  let app!: App;
  render(() => {
    app = createApp();
    return (
      <AppContext value={app}>
        <AppShell locale="de" title="Zeiteisen" brand="Zeiteisen">
          <LaterContext value={createLater(app)}>
            <button type="button" onClick={() => press(app)}>
              Öffnen
            </button>
            <LessonPopups />
          </LaterContext>
        </AppShell>
      </AppContext>
    );
  });
  return app;
}

/** What `read` finds in every picture, each once, until `stop` */
export function seenBy<Seen>(read: () => Seen) {
  const seen = new Set<Seen>();
  let next = requestAnimationFrame(function look() {
    seen.add(read());
    next = requestAnimationFrame(look);
  });
  return {
    stop: () => {
      cancelAnimationFrame(next);
      return [...seen];
    },
  };
}
