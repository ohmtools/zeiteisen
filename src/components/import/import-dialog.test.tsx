import { beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";

import {
  classIn,
  profileOf,
  renderApp,
  timetableOf,
} from "~/components/groups/testing";
import { timetableFile } from "~/lib/files/saved";
import { linkOf } from "~/lib/links/writing";
import { PROFILES } from "~/lib/storage";
import { byAnotherTab, createServer } from "~/state/catalog.testing";
import { useLater } from "~/state/later";
import { ImportPopup } from "./import-popup";

const PATH = "timetables/BEI3.timetable";
const LINKED = timetableOf("BEI3", [classIn()]);
const LINK = linkOf(profileOf("", [LINKED]), "https://zeiteisen.example.org/");

const dialog = page.getByRole("dialog", { name: "Profil importieren" });
const confirm = dialog.getByRole("button", { name: "Importieren" });
const namesIn = (app: ReturnType<typeof renderApp>) =>
  app.profiles.all().map(({ name }) => name);

beforeEach(() => page.viewport(1000, 800));

/** The dialog stands in its second step. */
async function open() {
  const server = createServer({
    [PATH]: JSON.parse(timetableFile(LINKED).text),
  });
  server.hold(PATH);
  let later!: ReturnType<typeof useLater>;
  const app = renderApp([profileOf("Vorher")], () => {
    later = useLater();
    return <ImportPopup />;
  });
  later.catalog.change({ mode: "auto" });
  app.open.show({ kind: "import", link: LINK });
  await expect.element(dialog).toBeVisible();
  return { app, server };
}

/** The import is pressed, and the server keeps back the timetable of the link. */
async function start() {
  const { app, server } = await open();
  await dialog.getByRole("textbox").fill("Mias Plan");
  await confirm.click();
  await vi.waitFor(() => expect(server.asked).toContain(PATH));
  return { app, server };
}

it("what comes after the dialog was closed does nothing", async () => {
  const { app, server } = await start();
  await dialog.getByRole("button", { name: "Abbrechen" }).click();
  await expect.element(dialog).not.toBeInTheDocument();
  await server.letGo();
  expect(namesIn(app)).toEqual(["Vorher"]);
  expect(app.open.popupOf("import").isOpen()).toBe(false);
});

it("offline it says once that more may be online", async () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const { app } = await open();
  const warning = page.getByText(/möglicherweise online verfügbar/);
  await expect.element(warning).toBeVisible();
  await expect.element(confirm).toBeDisabled();
  await dialog.getByRole("textbox").fill("Mias Plan");
  await expect.element(warning).toBeVisible();
  expect(warning.elements()).toHaveLength(1);
  expect(app.profiles.all()).toHaveLength(1);
});

it("a name that another tab takes at the last moment is refused, and the dialog stays", async () => {
  const { app, server } = await start();
  byAnotherTab(PROFILES, [profileOf("Vorher"), profileOf("Mias Plan")])();
  await server.letGo();
  await expect
    .element(
      page
        .getByRole("region", { name: "Meldungen" })
        .getByText("Es gibt schon ein Profil mit diesem Namen."),
    )
    .toBeVisible();
  await expect.element(dialog).toBeVisible();
  expect(namesIn(app)).toEqual(["Vorher", "Mias Plan"]);
});
