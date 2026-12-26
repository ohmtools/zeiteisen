import { beforeEach, expect, it } from "vitest";
import { page } from "vitest/browser";

import { DEGREES } from "~/lib/storage";
import { renderSettings } from "./testing";

const button = (name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });
const dialog = (name: string) => page.getByRole("dialog", { name });

beforeEach(() => page.viewport(1200, 800));

const programs = (...names: string[]) => ({
  [DEGREES.key]: DEGREES.write(names.map((name) => ({ name, modules: [] }))),
});

it("the last own degree program leaves the focus to the row that loads new ones", async () => {
  const app = renderSettings(programs("B-X"));
  app.open.settings.show("ownFiles");
  await button("Eigene Studiengänge entfernen…").click();
  await button("B-X entfernen").click();
  await expect.element(dialog("Eigene Studiengänge")).not.toBeInTheDocument();
  await expect.element(button("Studiengänge laden…")).toHaveFocus();
});
