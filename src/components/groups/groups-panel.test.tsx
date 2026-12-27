import { flush } from "solid-js";
import { beforeEach, expect, it, onTestFinished } from "vitest";
import { page } from "vitest/browser";

import { closePopup } from "~/components/closing";
import "~/components/late-parts.testing";
import { PickerPopup } from "~/components/picker/picker-popup";
import "~/components/picker/picker-dialog";
import "~/components/profiles/name-dialogs";
import { ProfilePopups } from "~/components/profiles/profile-popups";
import { renderApp } from "~/components/testing";
import { lessonEdited } from "~/lib/lesson/changes";
import type { Lesson } from "~/lib/model/lesson";
import type { Profile } from "~/lib/model/profile";
import { lesson, profile, timetable } from "~/lib/model/testing";
import { changed } from "~/lib/profiles/held";
import { timetableRenamed } from "~/lib/profiles/steps";
import { PROFILES } from "~/lib/storage";
import type { App } from "~/state/app";
import { hearStorage } from "~/state/storage.testing";

import { GroupsPanel } from "./groups-panel";

beforeEach(() => page.viewport(1440, 900));

const dialog = page.getByRole("dialog");
const panel = page.getByRole("region", { name: /^(Gruppen|Kategorie 2)$/ });
const button = (name: string | RegExp) =>
  panel.getByRole("button", { name, exact: true });

/** What was used before is beside the panel, as the header is. */
function start(...given: Profile[]) {
  const app = renderApp({ profiles: given }, () => (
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
  hearStorage(PROFILES.key);
  flush();
};
const focusIsInPanel = () =>
  expect
    .poll(() => panel.element().contains(document.activeElement))
    .toBe(true);

const FILLED = profile("Plan A", [timetable("T", [lesson("MA3")])]);
const locked = (profile: Profile) => ({ ...profile, isLocked: true });

it.each<[string, Profile, string, (profile: Profile) => Profile]>([
  [
    "renames the timetable",
    FILLED,
    "T umbenennen oder entfernen",
    timetableRenamed("T", "Neu"),
  ],
  ["locks it", FILLED, "T umbenennen oder entfernen", locked],
  ["locks the empty one", profile("Plan A"), "Stundenpläne hinzufügen", locked],
])(
  "another tab %s: the dialog closes, the focus is in the panel",
  async (_, given, opener, change) => {
    const app = start(given, profile("Plan B"));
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

const LINE = "Mo 08:00 bearbeiten";
const inGroup = (name: string) => lesson(name, { kinds: ["Ue"], group: "2.1" });

/** Renames a class as its form does, and says so. */
function rename(app: App, lesson: Lesson) {
  const popup = app.open.popup();
  if (popup?.kind !== "lesson") throw new Error("no form");
  const { profile, timetable, entry } = popup.about;
  app.profiles.apply(
    changed(profile, lessonEdited({ timetable, entry: entry! }, lesson)),
  );
  closePopup(app.open, () =>
    popup.onStored?.({ timetable, place: entry!.place }),
  );
}

it("a class that another subject has now: the focus goes to its row", async () => {
  const app = start(
    profile("Plan A", [
      timetable("T", [inGroup("MA3"), inGroup("TM"), inGroup("TM")]),
    ]),
  );
  await button("Kategorie 2 öffnen").click();
  await button(/^TM Ue/).click();
  await button(`TM ${LINE}`).first().click();
  rename(app, inGroup("MA3"));
  await expect.element(button(/^MA3 Ue/)).toHaveFocus();
  await button(/^TM Ue/).click();
  await button(/^TM Ue/).click();
  await button(`TM ${LINE}`).click();
  rename(app, inGroup("PHY"));
  await expect.element(button(/^PHY Ue/)).toHaveFocus();
});

it("a search in a category without a hit says so", async () => {
  start(profile("Plan A", [timetable("T", [inGroup("MA3")])]));
  await button("Kategorie 2 öffnen").click();
  await panel.getByRole("searchbox").fill("xyz");
  await expect.element(panel.getByText("Nichts gefunden.")).toBeVisible();
});

it("a subject with groups in two categories: each view says so and offers “Nur diese”", async () => {
  const X = ["2.1", "3.1"].map((group) => lesson("X", { group }));
  start(profile("Plan A", [timetable("T", X)]));
  await button("Kategorie 2 öffnen").click();
  await button("X SU 2.1 3.1").click();
  const hint = panel.getByText(/^In mehreren Gruppen gewählt/);
  await expect.element(hint).toBeVisible();
  await expect.element(panel.getByText("Gruppe 3.1")).not.toBeInTheDocument();
  await button("Nur diese").click();
  await expect.element(button("X SU 2.1")).toBeVisible();
  await expect.element(hint).not.toBeInTheDocument();
});

it("with large text the panel's own words wrap and are never cut", async () => {
  await page.viewport(360, 800);
  document.documentElement.style.fontSize = "32px";
  onTestFinished(() => {
    document.documentElement.style.removeProperty("font-size");
  });
  start(FILLED);
  for (const words of [
    "Eigener Stundenplan · keine Updates",
    "Termine ohne Gruppe",
  ]) {
    const line = page.getByText(words, { exact: true });
    await expect.element(line).toBeVisible();
    const { scrollWidth, clientWidth } = line.element();
    expect(scrollWidth, words).toBeLessThanOrEqual(clientWidth);
  }
});

it("with large text what the panel says of a timetable breaks between words and not within them", async () => {
  await page.viewport(360, 800);
  document.documentElement.style.fontSize = "32px";
  onTestFinished(() => {
    document.documentElement.style.removeProperty("font-size");
  });
  start(FILLED);
  const line = page.getByText("Eigener Stundenplan · keine Updates");
  await expect.element(line).toBeVisible();
  const words = line.element().firstChild as Text;
  const broken = [...words.data.matchAll(/\S+/g)].filter(
    ({ 0: word, index }) => {
      const range = document.createRange();
      range.setStart(words, index);
      range.setEnd(words, index + word.length);
      return range.getClientRects().length > 1;
    },
  );
  expect(broken.map(([word]) => word)).toEqual([]);
});
