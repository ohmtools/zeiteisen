import { render } from "@solidjs/testing-library";

import { AppShell } from "~/components/ohmtools/app-shell";
import { type App, AppContext, createApp } from "~/state/app";
import { chooseLanguage } from "~/state/language";
import { createLater, LaterContext } from "~/state/later";
import { Settings } from "./settings";

/** The settings in an app with these texts in its storage; without a mode of its own it asks no catalog. */
export function renderSettings(texts: Record<string, string>): App {
  localStorage.clear();
  localStorage.setItem("tt.catalogmode.v1", '"ignore"');
  for (const [key, text] of Object.entries(texts))
    localStorage.setItem(key, text);
  chooseLanguage("de");
  let app!: App;
  render(() => {
    app = createApp();
    return (
      <AppContext value={app}>
        <AppShell locale="de" title="Zeiteisen" brand="Zeiteisen">
          <LaterContext value={createLater(app)}>
            <Settings />
          </LaterContext>
        </AppShell>
      </AppContext>
    );
  });
  return app;
}
