import { flush } from "solid-js";
import { beforeEach, expect, it, onTestFinished } from "vitest";
import { page } from "vitest/browser";

import { renderApp } from "~/components/testing";
import { backupIn } from "~/lib/files/backup";
import { toast } from "~/lib/ohmtools/toasts";
import { CATALOG_URL, DATES, DEGREES, LOCATIONS, SOURCES } from "~/lib/storage";
import { byAnotherTab, createServer, refuse } from "~/state/catalog.testing";
import { chooseLanguage } from "~/state/language";
import { Settings } from "./settings";

const button = (name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });
const dialog = (name: string) => page.getByRole("dialog", { name });

beforeEach(async () => {
  // Those of the test before would lie over the buttons.
  toast.dismiss();
  await page.viewport(1200, 800);
});

const start = (texts: Record<string, string> = {}) =>
  renderApp({ texts }, Settings);
const SEMESTER = {
  year: 2026,
  lectureStart: "2026-10-05",
  lectureEnd: "2027-01-22",
  events: [],
};
const programs = (...names: string[]) => ({
  [DEGREES.key]: DEGREES.write(names.map((name) => ({ name, modules: [] }))),
});

it("the second press on “Alle entfernen”, while the dialog moves out, says nothing more", async () => {
  const app = start(programs("B-X", "B-Y"));
  app.open.settings.show("ownFiles");
  await button("Eigene Studiengänge entfernen…").click();
  const all = button("Alle entfernen");
  await expect.element(all).toBeVisible();
  const press = all.element() as HTMLButtonElement;
  press.click();
  flush();
  press.click();
  const said = page.getByText(/^Eigene Studiengänge entfernt/);
  await expect.element(said.first()).toBeVisible();
  expect(said.elements()).toHaveLength(1);
});

it("a backup that is refused is refused once, also after a double press", async () => {
  const app = start();
  const backup = backupIn(() => null);
  app.open.show({ kind: "loadBackup", backup });
  const load = button("Laden und ersetzen");
  await expect.element(load).toBeVisible();
  refuse();
  const press = load.element() as HTMLButtonElement;
  press.click();
  flush();
  press.click();
  const said = page.getByText(/Es wurde nichts geändert/);
  await expect.element(said.first()).toBeVisible();
  expect(said.elements()).toHaveLength(1);
});

it("an address of a catalog that could be stored once and does not do any more is refused at its field", async () => {
  const address = "https://example.org/catalog/?token=1";
  const app = start({
    [CATALOG_URL.key]: CATALOG_URL.write(address),
  });
  app.open.settings.show("catalog");
  await button(/^Katalog-URL…/).click();
  const field = dialog("Katalog-URL").getByLabelText("URL");
  await expect.element(field).toHaveValue(address);
  await expect.element(field).toHaveAttribute("aria-invalid", "true");
  await expect
    .element(field)
    .toHaveAccessibleDescription(
      "Gib eine vollständige Adresse ein, die mit https:// beginnt, ohne „?“, „#“ und Zugangsdaten. http:// geht nur für diesen Computer (localhost oder 127.0.0.1).",
    );
});

it("an address that is being typed stays when another tab stores one", async () => {
  const app = start();
  app.open.settings.show("catalog");
  await button(/^Katalog-URL…/).click();
  const field = dialog("Katalog-URL").getByLabelText("URL");
  await field.fill("https://example.org/ha");
  byAnotherTab(CATALOG_URL, "https://example.net/catalog/")();
  await expect.element(field).toHaveValue("https://example.org/ha");
});

it("the way back to the catalog's dates shows that they are on their way", async () => {
  const server = createServer({ "dates.json": SEMESTER });
  server.hold("dates.json");
  const app = renderApp(
    {
      mode: "freeze",
      semester: { ...SEMESTER, lectureEnd: "2027-02-05" },
      texts: {
        [SOURCES.key]: SOURCES.write({ dates: null, datesManual: true }),
      },
    },
    Settings,
  );
  app.open.settings.show("ownFiles");
  const row = button(/^Katalog-Termine verwenden/);
  await row.click();
  await expect.element(row).toHaveAttribute("aria-busy", "true");
  await expect.element(row).toBeDisabled();
  await expect.element(row).toHaveFocus();
  await server.letGo();
  const next = button("Termine laden…");
  await expect.element(next).toHaveFocus();
  await expect.element(next).toBeEnabled();
  await expect.element(next).not.toHaveAttribute("aria-busy");
  expect(DATES.read(localStorage.getItem(DATES.key))).toEqual(SEMESTER);
});

it("the way back to the catalog's dates is not told as done where the browser refuses to store it", async () => {
  createServer({ "dates.json": SEMESTER });
  const app = renderApp(
    {
      mode: "freeze",
      semester: { ...SEMESTER, lectureEnd: "2027-02-05" },
      texts: {
        [SOURCES.key]: SOURCES.write({ dates: null, datesManual: true }),
      },
    },
    Settings,
  );
  app.open.settings.show("ownFiles");
  const row = button(/^Katalog-Termine verwenden/);
  await expect.element(row).toBeVisible();
  refuse(DATES.key, SOURCES.key);
  await row.click();
  // It holds in this tab.
  await expect.element(button("Termine laden…")).toBeEnabled();
  expect(app.dates.value()).toEqual(SEMESTER);
  expect(
    page.getByText("Globale Termine aus dem Katalog aktualisiert.").elements(),
  ).toEqual([]);
});

it("the dialog for the names says while it moves out what it said before", async () => {
  const app = start();
  const names = dialog("Namen deiner Studiengänge");
  app.open.show({
    kind: "degreeProgramNames",
    files: [{ name: "B-X", modules: [] }],
  });
  await expect.element(names).toBeVisible();
  const said = names.element().textContent;
  const seen = new Set<string | null>();
  const watched = new MutationObserver(() => {
    if (names.query()) seen.add(names.element().textContent);
  });
  watched.observe(document.body, { childList: true, subtree: true });
  await button("Laden").click();
  await expect.element(names).not.toBeInTheDocument();
  watched.disconnect();
  expect(DEGREES.read(localStorage.getItem(DEGREES.key))).toHaveLength(1);
  expect([...seen].filter((text) => text !== said)).toEqual([]);
});

it("the second press on “Laden” below the names, while the dialog moves out, loads nothing more", async () => {
  start().open.show({
    kind: "degreeProgramNames",
    files: ["B-X", "B-Y"].map((name) => ({ name, modules: [] })),
  });
  await expect.element(button("Laden")).toBeVisible();
  const press = button("Laden").element() as HTMLButtonElement;
  press.click();
  flush();
  press.click();
  const said = page.getByText("2 Studiengänge geladen.");
  await expect.element(said.first()).toBeVisible();
  expect(said.elements()).toHaveLength(1);
});

it("a name that does not do for a degree program is spoken", async () => {
  const app = start();
  app.open.show({
    kind: "degreeProgramNames",
    files: [{ name: "B-X", modules: [] }],
  });
  const names = dialog("Namen deiner Studiengänge");
  await names.getByRole("textbox").fill("a/b");
  await expect
    .element(names.getByRole("textbox"))
    .toHaveAccessibleDescription(
      'Namen dürfen < > : " / \\ | ? * nicht enthalten: Sie werden zu Dateinamen.',
    );
});

it.each([
  ["a phone", 400],
  ["a tablet", 834],
  ["a wide screen", 1200],
])(
  "the last own degree program leaves the focus to the row that loads new ones on %s",
  async (_, width) => {
    await page.viewport(width, 800);
    const app = start(programs("B-X"));
    app.open.settings.show("ownFiles");
    await button("Eigene Studiengänge entfernen…").click();
    await button("B-X entfernen").click();
    await expect.element(dialog("Eigene Studiengänge")).not.toBeInTheDocument();
    await expect.element(button("Studiengänge laden…")).toHaveFocus();
  },
);

it("with text at 150 % on a phone every mode of the catalog can be read", async () => {
  await page.viewport(360, 740);
  document.documentElement.style.fontSize = "24px";
  onTestFinished(() => {
    document.documentElement.style.removeProperty("font-size");
  });
  start().open.settings.show("catalog");
  const modes = page.getByRole("tablist", { name: "Modus" }).getByRole("tab");
  await expect.element(modes.first()).toBeVisible();
  const cut = () =>
    modes
      .elements()
      .filter((mode) => {
        const { left, right } = mode.getBoundingClientRect();
        return left < 0 || right > innerWidth;
      })
      .map((mode) => mode.textContent);
  await expect.poll(cut).toEqual([]);
});

it("with text at 200 % on a phone the list of the own degree programs is there to choose from", async () => {
  await page.viewport(360, 740);
  document.documentElement.style.fontSize = "32px";
  onTestFinished(() => {
    document.documentElement.style.removeProperty("font-size");
  });
  const app = start(programs("B-X", "B-Y"));
  app.open.settings.show("ownFiles");
  await button("Eigene Studiengänge entfernen…").click();
  const list = dialog("Eigene Studiengänge").getByRole("list");
  await expect.element(button("Alle entfernen")).toBeInTheDocument();
  const row = list.getByRole("listitem").first().element();
  expect(list.element().clientHeight).toBeGreaterThanOrEqual(row.clientHeight);
});

it("with text at 200 % on a phone what is set stands below the words of its row and breaks none", async () => {
  await page.viewport(360, 740);
  document.documentElement.style.fontSize = "32px";
  onTestFinished(() => {
    document.documentElement.style.removeProperty("font-size");
  });
  start(programs("B-X")).open.settings.show("ownFiles");
  const label = page.getByText("Studiengänge hinzufügen…", { exact: true });
  await expect.element(label).toBeVisible();
  const line = parseFloat(getComputedStyle(label.element()).lineHeight);
  expect(label.element().clientHeight).toBeLessThanOrEqual(2 * line + 1);
});

it("in a window at 400 % (320 × 256) one of the own degree programs, and the field for a name, can be seen", async () => {
  await page.viewport(320, 256);
  const app = start(programs("B-X", "B-Y"));
  app.open.show({ kind: "ownDegreePrograms" });
  const row = dialog("Eigene Studiengänge").getByRole("listitem").first();
  await expect.element(row).toBeInTheDocument();
  expect(row.element().parentElement!.clientHeight).toBeGreaterThanOrEqual(
    row.element().clientHeight,
  );
  app.open.show({
    kind: "degreeProgramNames",
    files: ["B-V", "B-W"].map((name) => ({ name, modules: [] })),
  });
  const field = dialog("Namen deiner Studiengänge").getByRole("textbox");
  await expect.element(field.first()).toBeInTheDocument();
  expect(
    field.first().element().closest("form")!.clientHeight,
  ).toBeGreaterThanOrEqual(60);
});

it("with text at 150 % on a phone the rows of the own files say whole what they do", async () => {
  await page.viewport(360, 740);
  document.documentElement.style.fontSize = "24px";
  onTestFinished(() => {
    document.documentElement.style.removeProperty("font-size");
  });
  start(programs("B-X")).open.settings.show("ownFiles");
  for (const words of [
    "Studiengänge hinzufügen…",
    "Eigene Studiengänge entfernen…",
  ]) {
    const label = page.getByText(words, { exact: true });
    await expect.element(label).toBeVisible();
    const { scrollWidth, clientWidth } = label.element();
    expect.soft(scrollWidth, words).toBeLessThanOrEqual(clientWidth);
  }
});

it("says once what the catalog has anew, also when the language changes then", async () => {
  const places = (name: string) => ({
    "locations.json": { locations: [{ code: "KA", name }] },
  });
  const server = createServer(places("Kesslerplatz"));
  const app = renderApp({ mode: "auto" }, Settings);
  const { catalog } = app.later()!;
  catalog.ask();
  await expect.poll(() => catalog.locations()[0]?.name).toBe("Kesslerplatz");
  server.serve(places("Keßlerplatz"));
  catalog.ask();
  // Not what a screen reader is told of it
  const news = page
    .getByRole("listitem")
    .getByText(/aus dem Katalog aktualisiert|from the catalog/);
  await expect.element(news).toBeVisible();
  app.open.settings.show("general");
  chooseLanguage("en");
  await expect.element(page.getByText("Language")).toBeVisible();
  expect(news.elements()).toHaveLength(1);
});

it("the dialog with what helps a bug report is called as the row that opens it", async () => {
  start().open.settings.show("about");
  const row = page.getByRole("button", { name: /^Debug-/ });
  await expect.element(row).toBeVisible();
  const name = row.element().textContent;
  await row.click();
  await expect
    .element(page.getByRole("dialog", { name: /^Debug-/ }))
    .toBeVisible();
  const title = page
    .getByRole("dialog", { name: /^Debug-/ })
    .getByRole("heading");
  await expect.poll(() => title.element().textContent).toBe(name);
});

it("with text at 200 % on a phone the version and the link to the source stand within the page", async () => {
  await page.viewport(360, 740);
  document.documentElement.style.fontSize = "32px";
  onTestFinished(() => {
    document.documentElement.style.removeProperty("font-size");
  });
  start().open.settings.show("about");
  const link = page.getByRole("link", { name: "Quellcode auf GitHub" });
  await expect.element(link).toBeInTheDocument();
  const version = link.element().parentElement!.querySelector(".font-mono")!;
  for (const one of [version, link.element()])
    expect
      .soft(one.getBoundingClientRect().right)
      .toBeLessThanOrEqual(innerWidth);
});

it("own degree programs that are removed can be brought back, one and all", async () => {
  const app = start(programs("B-X", "B-Y"));
  app.open.show({ kind: "ownDegreePrograms" });
  const kept = () => app.later()!.ownFiles.degreePrograms().length;
  await button("B-X entfernen").click();
  await button("Rückgängig").click();
  expect(kept()).toBe(2);
  await expect.element(button("Rückgängig")).not.toBeInTheDocument();
  await button("Alle entfernen").click();
  expect(kept()).toBe(0);
  await button("Rückgängig").click();
  expect(kept()).toBe(2);
});

it("own degree programs come back where they stood", async () => {
  const app = start(programs("B-X", "B-Y"));
  app.open.show({ kind: "ownDegreePrograms" });
  await button("B-X entfernen").click();
  await button("Rückgängig").click();
  const { degreePrograms } = app.later()!.ownFiles;
  expect(degreePrograms().map(({ name }) => name)).toEqual(["B-X", "B-Y"]);
});

it("own locations can be brought back from the catalog's", async () => {
  const own = LOCATIONS.write([]);
  const texts = { [LOCATIONS.key]: own };
  const app = renderApp({ mode: "freeze", texts }, Settings);
  app.open.settings.show("ownFiles");
  await button(/^Katalog-Standorte verwenden/).click();
  expect(localStorage.getItem(LOCATIONS.key)).toBe("null");
  await button("Rückgängig").click();
  expect(localStorage.getItem(LOCATIONS.key)).toBe(own);
});

it("own dates can be brought back from the catalog's", async () => {
  createServer({ "dates.json": SEMESTER });
  const own = { ...SEMESTER, lectureEnd: "2027-02-05" };
  const sources = SOURCES.write({ dates: null, datesManual: true });
  const app = renderApp(
    { mode: "freeze", semester: own, texts: { [SOURCES.key]: sources } },
    Settings,
  );
  app.open.settings.show("ownFiles");
  await button(/^Katalog-Termine verwenden/).click();
  await button("Rückgängig").click();
  expect(DATES.read(localStorage.getItem(DATES.key))).toEqual(own);
  expect(SOURCES.read(localStorage.getItem(SOURCES.key)).datesManual).toBe(
    true,
  );
});

it("own locations, dates and degree programs can be brought back also where the browser refuses to store that they are gone", async () => {
  createServer({ "dates.json": SEMESTER });
  const own = { ...SEMESTER, lectureEnd: "2027-02-05" };
  const app = renderApp(
    {
      mode: "freeze",
      semester: own,
      texts: {
        [LOCATIONS.key]: LOCATIONS.write([]),
        [SOURCES.key]: SOURCES.write({ dates: null, datesManual: true }),
        ...programs("B-X", "B-Y"),
      },
    },
    Settings,
  );
  const { catalog, ownFiles } = app.later()!;
  const undo = async () => {
    await button("Rückgängig").click();
    await expect.element(button("Rückgängig")).not.toBeInTheDocument();
  };
  app.open.settings.show("ownFiles");
  const refusal = refuse();
  onTestFinished(() => void refusal.mockRestore());
  await button(/^Katalog-Standorte verwenden/).click();
  expect(ownFiles.locations()).toBeNull();
  await undo();
  expect(ownFiles.locations()).toEqual([]);
  await button(/^Katalog-Termine verwenden/).click();
  await undo();
  expect(catalog.sources().datesManual).toBe(true);
  app.open.show({ kind: "ownDegreePrograms" });
  await button("B-X entfernen").click();
  await undo();
  expect(ownFiles.degreePrograms()).toHaveLength(2);
});

it("the list of what can be deleted says that dates from an own catalog go with the settings", async () => {
  const app = start({
    [CATALOG_URL.key]: CATALOG_URL.write("https://example.org/catalog/"),
    [DATES.key]: DATES.write(SEMESTER),
    [SOURCES.key]: SOURCES.write({
      dates: { path: "dates.json", hash: "a" },
      datesManual: false,
    }),
  });
  app.open.show({ kind: "deleteData" });
  const settings = dialog("Daten löschen")
    .getByRole("listitem")
    .filter({ has: page.getByRole("checkbox", { name: /^Einstellungen/ }) });
  await expect.poll(() => settings.element().textContent).toContain("Termine");
});
