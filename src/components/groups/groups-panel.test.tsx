import { flush } from "solid-js";
import { beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";

import { PickerPopup } from "~/components/picker/picker-popup";
import "~/components/picker/picker-dialog";
import "~/components/profiles/name-dialogs";
import { ProfilePopups } from "~/components/profiles/profile-popups";
import type { Profile } from "~/lib/model/profile";
import { timetableRenamed } from "~/lib/profiles/steps";
import { PROFILES } from "~/lib/storage";
import type { App } from "~/state/app";
import { GroupsPanel } from "./groups-panel";
import { classIn, profileOf, renderApp, timetableOf } from "./testing";

beforeEach(() => page.viewport(1440, 900));

const dialog = page.getByRole("dialog");
const panel = page.getByRole("region", { name: /^(Gruppen|Kategorie 2)$/ });
const button = (name: string | RegExp) =>
  panel.getByRole("button", { name, exact: true });

/** What was used before is beside the panel, as the header is. */
function start(...given: Profile[]) {
  const app = renderApp(given, () => (
    <>
      <button type="button">Kopfzeile</button>
      <GroupsPanel />
      <ProfilePopups />
      <PickerPopup />
    </>
  ));
  app.open.panels.show("groups");
  flush();
  return app;
}

const inAnotherTab = (app: App, change: (profile: Profile) => Profile) => {
  localStorage.setItem(
    PROFILES.key,
    PROFILES.write(app.profiles.all().map(change)),
  );
  dispatchEvent(new StorageEvent("storage", { key: PROFILES.key }));
  flush();
};
const focusIsInPanel = () =>
  expect
    .poll(() => panel.element().contains(document.activeElement))
    .toBe(true);

const FILLED = profileOf("Plan A", [timetableOf("T", [classIn()])]);
const locked = (profile: Profile) => ({ ...profile, isLocked: true });

it.each<[string, Profile, string, (profile: Profile) => Profile]>([
  [
    "renames the timetable",
    FILLED,
    "T umbenennen oder entfernen",
    timetableRenamed("T", "Neu"),
  ],
  ["locks it", FILLED, "T umbenennen oder entfernen", locked],
  [
    "locks the empty one",
    profileOf("Plan A"),
    "Stundenpläne hinzufügen",
    locked,
  ],
])(
  "another tab %s: the dialog closes, the focus is in the panel",
  async (_, profile, opener, change) => {
    const app = start(profile, profileOf("Plan B"));
    await page.getByRole("button", { name: "Kopfzeile" }).click();
    await button(opener).last().click();
    await expect
      .element(dialog.getByRole("button", { name: "Abbrechen" }))
      .toBeVisible();
    inAnotherTab(app, (one) => (one.name === "Plan A" ? change(one) : one));
    await expect.element(dialog).not.toBeInTheDocument();
    await focusIsInPanel();
  },
);
