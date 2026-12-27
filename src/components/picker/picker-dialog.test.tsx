import { flush } from "solid-js";
import { beforeEach, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

import "~/components/late-parts.testing";
import { compose, renderApp } from "~/components/testing";
import { timetableFile } from "~/lib/files/saved";
import { lesson, profile, timetable } from "~/lib/model/testing";
import type { CatalogMode } from "~/lib/model/catalog";
import { hashOf } from "~/lib/model/hash";
import { emptyProfile } from "~/lib/profiles/held";
import { created, timetableRenamed } from "~/lib/profiles/steps";
import { CATALOG_URL, PROFILES } from "~/lib/storage";
import { byAnotherTab, createServer } from "~/state/catalog.testing";
import { SettingsPopups } from "~/components/settings/settings-popups";
import "~/components/settings/settings-dialogs";
import { PickerPopup } from "./picker-popup";

vi.mock("~/lib/model/hash", { spy: true });

beforeEach(() => page.viewport(1000, 800));

const dialog = page.getByRole("dialog");
const button = (name: string) =>
  dialog.getByRole("button", { name, exact: true });

const start = (mode?: CatalogMode) =>
  renderApp(
    {
      profiles: [
        profile("Plan A"),
        profile("Plan B", [
          timetable("A", [lesson("TM")]),
          timetable("B", [lesson("CAD")]),
        ]),
      ],
      mode,
    },
    PickerPopup,
  );
type App = ReturnType<typeof start>;
const add = (app: App) =>
  app.open.show({
    kind: "picker",
    about: { profile: "Plan A", isChange: true },
  });

it("timetables are hashed only while it is open", async () => {
  const app = start();
  const hashed = vi.mocked(hashOf);
  const rename = (from: string, to: string) => {
    hashed.mockClear();
    app.profiles.changeIn("Plan B", timetableRenamed(from, to));
    flush();
  };
  rename("A", "A2");
  expect(hashed).not.toHaveBeenCalled();
  add(app);
  await expect.element(dialog.getByText("A2")).toBeVisible();
  rename("A2", "A3");
  expect(hashed).toHaveBeenCalled();
  await button("Abbrechen").click();
  await expect.element(dialog).not.toBeInTheDocument();
  rename("A3", "A4");
  expect(hashed).not.toHaveBeenCalled();
});

it("Enter in the search adds nothing", async () => {
  const app = start();
  add(app);
  await dialog.getByRole("checkbox", { name: "A" }).click();
  await expect.element(button("Hinzufügen")).toBeEnabled();
  await dialog.getByRole("searchbox").fill("B");
  await userEvent.keyboard("{Enter}");
  await expect.element(button("Hinzufügen")).toBeEnabled();
  expect(app.profiles.all()[0].timetables).toEqual([]);
  await button("Hinzufügen").click();
  await expect.element(dialog).not.toBeInTheDocument();
  expect(app.profiles.all()[0].timetables).toHaveLength(1);
});

it("Enter that ends an input method's composition in the search adds nothing", async () => {
  const app = start();
  add(app);
  await dialog.getByRole("checkbox", { name: "A" }).click();
  await dialog.getByRole("searchbox").click();
  await compose();
  await expect.element(button("Hinzufügen")).toBeEnabled();
  expect(app.profiles.all()[0].timetables).toEqual([]);
});

it("a name that another tab takes while the timetables load: nothing is said to be added, the dialog stays", async () => {
  const app = start();
  app.open.show({ kind: "picker" });
  await dialog.getByLabelText("Name").fill("Neu");
  await dialog.getByRole("checkbox", { name: "A" }).click();
  await expect.element(button("Anlegen")).toBeEnabled();
  (button("Anlegen").element() as HTMLElement).click();
  app.profiles.apply(created(emptyProfile("neu")));
  await expect
    .element(dialog.getByText("Es gibt schon ein Profil mit diesem Namen."))
    .toBeVisible();
  // No longer busy
  await expect
    .element(dialog.getByRole("checkbox", { name: "A" }))
    .toBeEnabled();
  expect(app.open.popup()?.kind).toBe("picker");
  await expect
    .element(dialog.getByRole("checkbox", { name: "A" }))
    .toBeChecked();
  await expect.element(page.getByText(/hinzugefügt/)).not.toBeInTheDocument();
  expect(app.profiles.all()).toHaveLength(3);
});

it("the name of a new profile cannot be changed any more while the timetables load", async () => {
  const PATH = "timetables/BEI3.timetable";
  const server = createServer({
    [PATH]: JSON.parse(timetableFile(timetable("", [lesson("MA3")])).text),
  });
  server.hold(PATH);
  const app = start("auto");
  app.open.show({ kind: "picker" });
  const name = dialog.getByLabelText("Name");
  await name.fill("Neu");
  await dialog.getByRole("checkbox", { name: "BEI3" }).click();
  await button("Anlegen").click();
  await expect.poll(() => server.asked).toContain(PATH);
  (name.element() as HTMLInputElement).select();
  await userEvent.keyboard("{Backspace}");
  await expect.element(name).toHaveValue("Neu");
  await server.letGo();
  expect(app.profiles.all().at(-1)?.name).toBe("Neu");
});

it("a search without a hit says so", async () => {
  const app = start();
  add(app);
  await dialog.getByRole("searchbox").fill("xyz");
  await expect.element(dialog.getByText("Nichts gefunden.")).toBeVisible();
  await button("Leerer Stundenplan").click();
  await expect.element(dialog.getByText("Neuer Stundenplan")).toBeVisible();
  await expect.element(dialog.getByText("Nichts gefunden.")).toBeVisible();
});

it("on a phone held sideways its buttons stay in sight and its rows within reach", async () => {
  await page.viewport(844, 390);
  const app = start();
  app.open.show({ kind: "picker" });
  const cancel = button("Abbrechen");
  await expect.element(cancel).toBeVisible();
  await expect
    .poll(() => {
      const { top, right, bottom } = cancel.element().getBoundingClientRect();
      const there = document.elementFromPoint(right - 8, (top + bottom) / 2);
      return cancel.element().contains(there);
    })
    .toBe(true);
  const row = dialog.getByRole("checkbox", { name: "A" });
  await row.click({ timeout: 2000 });
  await expect.element(row).toBeChecked();
});

it("offline it says once why nothing of the catalog is there", async () => {
  const isOnline = vi.spyOn(navigator, "onLine", "get");
  isOnline.mockReturnValue(false);
  const app = start("auto");
  add(app);
  const warnings = page.getByText(/^Du bist offline\. Stundenpläne/);
  await expect.element(warnings).toBeVisible();
  for (const now of [true, false]) {
    isOnline.mockReturnValue(now);
    window.dispatchEvent(new Event(now ? "online" : "offline"));
    flush();
  }
  await expect
    .element(dialog.getByText("Katalog nicht erreichbar"))
    .toBeVisible();
  expect(warnings.elements()).toHaveLength(1);
});

it("two that were picked and hold the same by now go into the profile once", async () => {
  const app = start();
  add(app);
  for (const name of ["A", "B"])
    await dialog.getByRole("checkbox", { name }).click();
  const [target, other] = app.profiles.all();
  byAnotherTab(PROFILES, [
    target,
    profile("Plan B", [other.timetables[0], timetable("B", [lesson("TM")])]),
  ])();
  await button("Hinzufügen").click();
  await expect.element(dialog).not.toBeInTheDocument();
  const [{ timetables }] = app.profiles.all();
  expect(timetables.map(({ entries }) => entries[0].lesson.name)).toEqual([
    "TM",
  ]);
});

it("“Erneut versuchen” shows that it is under way", async () => {
  const server = createServer({});
  const app = renderApp(
    {
      profiles: [profile("Plan A")],
      mode: "auto",
      texts: {
        [CATALOG_URL.key]: CATALOG_URL.write("https://example.org/catalog/"),
      },
    },
    PickerPopup,
  );
  add(app);
  const again = button("Erneut versuchen");
  await expect.element(again).toBeVisible();
  server.hold("https://example.org/catalog/index.json");
  const asked = server.asked.length;
  await again.click();
  await expect.poll(() => server.asked.length).toBeGreaterThan(asked);
  // Gone for “Katalog wird geladen…”, or busy
  const isAtRest = () =>
    again
      .elements()
      .some((one) => one.matches(":enabled:not([aria-busy='true'])"));
  await expect.poll(isAtRest).toBe(false);
});

it("what another tab has added while the files were loading is not added again", async () => {
  const PATH = "timetables/BEI3.timetable";
  const ma3 = lesson("MA3");
  const server = createServer({
    [PATH]: JSON.parse(timetableFile(timetable("", [ma3])).text),
  });
  server.hold(PATH);
  const app = start("auto");
  add(app);
  await dialog.getByRole("checkbox", { name: "BEI3" }).click();
  await button("Hinzufügen").click();
  await expect.poll(() => server.asked).toContain(PATH);
  byAnotherTab(PROFILES, [profile("Plan A", [timetable("BEI3", [ma3])])])();
  await server.letGo();
  await expect.element(dialog).not.toBeInTheDocument();
  expect(app.profiles.all()[0].timetables).toHaveLength(1);
});

it("in a window at 400 % (320 × 256) there is room for a timetable between title and buttons", async () => {
  await page.viewport(320, 256);
  add(start());
  const row = dialog.getByRole("checkbox", { name: "A" });
  await expect.element(row).toBeInTheDocument();
  const all = row.element().closest("[aria-busy], .overflow-y-auto")!;
  expect(all.parentElement!.clientHeight).toBeGreaterThanOrEqual(80);
});

it("whoever reads how an AI makes a timetable finds the picker as it was", async () => {
  const app = renderApp({ profiles: [profile("Plan A")] }, () => (
    <>
      <PickerPopup />
      <SettingsPopups />
    </>
  ));
  app.open.show({ kind: "picker" });
  await dialog.getByLabelText("Name").fill("Neu");
  await button("Mit KI erstellen lassen…").click();
  const skill = page.getByRole("dialog", {
    name: "Eigene Dateien mit KI erstellen",
  });
  await skill.getByRole("button", { name: "Schließen" }).last().click();
  await expect.element(skill).not.toBeInTheDocument();
  await expect.element(dialog.getByLabelText("Name")).toHaveValue("Neu");
});
