import { render } from "@solidjs/testing-library";

import { AppShell } from "~/components/ohmtools/app-shell";
import { type App, AppContext, createApp } from "~/state/app";
import { chooseLanguage } from "~/state/language";
import { createLater, type Later, LaterContext } from "~/state/later";
import { Settings } from "./settings";

/** The settings in an app with these texts in its storage; without a mode of its own it asks no catalog. */
export function renderSettings(texts: Record<string, string>): {
  app: App;
  later: Later;
} {
  localStorage.clear();
  localStorage.setItem("tt.catalogmode.v1", '"ignore"');
  for (const [key, text] of Object.entries(texts))
    localStorage.setItem(key, text);
  chooseLanguage("de");
  let app!: App;
  let later!: Later;
  render(() => {
    app = createApp();
    later = createLater(app);
    return (
      <AppContext value={app}>
        <AppShell locale="de" title="Zeiteisen" brand="Zeiteisen">
          <LaterContext value={later}>
            <Settings />
          </LaterContext>
        </AppShell>
      </AppContext>
    );
  });
  return { app, later };
}
