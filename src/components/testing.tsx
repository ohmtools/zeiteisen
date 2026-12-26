import type { JSX } from "@solidjs/web";
import { render } from "@solidjs/testing-library";
import { flush, onSettled } from "solid-js";
import { afterEach, beforeEach, vi } from "vitest";
import { cdp, server } from "vitest/browser";

import { AppShell } from "~/components/ohmtools/app-shell";
import type { CatalogMode } from "~/lib/model/catalog";
import type { Profile } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { CATALOG_MODE, DATES, NOTES, PROFILES } from "~/lib/storage";
import { type App, AppContext, createApp } from "~/state/app";
import { chooseLanguage } from "~/state/language";
import { createLater, LaterContext } from "~/state/later";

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

/** As Vite says that a part did not come */
export const missPart = () => {
  const payload = new TypeError("no /a.js");
  dispatchEvent(Object.assign(new Event("vite:preloadError"), { payload }));
  flush();
};

export interface Stored {
  profiles?: Profile[];
  semester?: Semester;
  notes?: string;
  /** Without one the app asks no catalog. */
  mode?: CatalogMode;
  /** Whatever else, by its key */
  texts?: Record<string, string>;
}

/** The storage holds exactly this, and the app speaks German. */
export function store({
  profiles,
  semester,
  notes,
  mode = "ignore",
  texts,
}: Stored) {
  localStorage.clear();
  const all = {
    [PROFILES.key]: profiles && PROFILES.write(profiles),
    [DATES.key]: semester && DATES.write(semester),
    [NOTES.key]: notes && NOTES.write(notes),
    [CATALOG_MODE.key]: CATALOG_MODE.write(mode),
    ...texts,
  };
  for (const [key, text] of Object.entries(all))
    if (text !== undefined) localStorage.setItem(key, text);
  chooseLanguage("de");
}

/** A part of the app, with this in the storage */
export function renderApp(stored: Stored, part: () => JSX.Element): App {
  store(stored);
  let app!: App;
  render(() => {
    app = createApp();
    const later = createLater(app);
    onSettled(() => app.setLater(later));
    return (
      <AppContext value={app}>
        <AppShell locale="de" title="Zeiteisen" brand="Zeiteisen">
          <LaterContext value={later}>{part()}</LaterContext>
        </AppShell>
      </AppContext>
    );
  });
  flush();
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
