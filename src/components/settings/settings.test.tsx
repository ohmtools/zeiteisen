import { beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";

import { CATALOG_MODE, DEGREES } from "~/lib/storage";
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

it("the last own degree program leaves the focus to the row that loads new ones", async () => {
  const { app } = renderSettings(programs("B-X"));
  app.open.settings.show("ownFiles");
  await button("Eigene Studiengänge entfernen…").click();
  await button("B-X entfernen").click();
  await expect.element(dialog("Eigene Studiengänge")).not.toBeInTheDocument();
  await expect.element(button("Studiengänge laden…")).toHaveFocus();
});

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
