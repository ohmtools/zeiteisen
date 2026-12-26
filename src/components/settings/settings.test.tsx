import { beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";

import { CATALOG_MODE, CATALOG_URL, DEGREES } from "~/lib/storage";
import { createServer } from "~/state/catalog.testing";
import { chooseLanguage } from "~/state/language";
import { renderSettings } from "./testing";

const button = (name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });
const dialog = (name: string) => page.getByRole("dialog", { name });

beforeEach(() => page.viewport(1200, 800));

const programs = (...names: string[]) => ({
  [DEGREES.key]: DEGREES.write(names.map((name) => ({ name, modules: [] }))),
});

it("an address of a catalog that could be stored once and does not do any more is refused at its field", async () => {
  const address = "https://example.org/catalog/?token=1";
  const { app } = renderSettings({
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

it("a name that does not do for a degree program is spoken", async () => {
  const { app } = renderSettings({});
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
    const { app } = renderSettings(programs("B-X"));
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
  const { app, later } = renderSettings({
    [CATALOG_MODE.key]: CATALOG_MODE.write("auto"),
  });
  later.catalog.ask();
  await vi.waitFor(() =>
    expect(later.catalog.locations()[0]?.name).toBe("Kesslerplatz"),
  );
  server.serve(places("Keßlerplatz"));
  later.catalog.ask();
  const news = page.getByText(/aus dem Katalog aktualisiert|from the catalog/);
  await expect.element(news).toBeVisible();
  app.open.settings.show("general");
  chooseLanguage("en");
  await expect.element(page.getByText("Language")).toBeVisible();
  expect(news.elements()).toHaveLength(1);
});
