import { flush } from "solid-js";
import { beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";

import { renderApp } from "~/components/testing";
import { backupIn } from "~/lib/files/backup";
import { CATALOG_URL, DATES, DEGREES, SOURCES } from "~/lib/storage";
import { byAnotherTab, createServer, refuse } from "~/state/catalog.testing";
import { chooseLanguage } from "~/state/language";
import { Settings } from "./settings";

const button = (name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });
const dialog = (name: string) => page.getByRole("dialog", { name });

beforeEach(() => page.viewport(1200, 800));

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
    .element(dialog("Katalog-URL").getByRole("alert"))
    .toHaveTextContent(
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

it("a name that does not do for a degree program is spoken", async () => {
  const app = start();
  app.open.show({
    kind: "degreeProgramNames",
    files: [{ name: "B-X", modules: [] }],
  });
  const names = dialog("Namen deiner Studiengänge");
  await names.getByRole("textbox").fill("a/b");
  await expect
    .element(names.getByRole("alert"))
    .toHaveTextContent(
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
  const news = page.getByText(/aus dem Katalog aktualisiert|from the catalog/);
  await expect.element(news).toBeVisible();
  app.open.settings.show("general");
  chooseLanguage("en");
  await expect.element(page.getByText("Language")).toBeVisible();
  expect(news.elements()).toHaveLength(1);
});
