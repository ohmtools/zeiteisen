import { beforeEach, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";

import "~/components/late-parts.testing";
import { renderApp } from "~/components/testing";
import { lesson, profile, timetable } from "~/lib/model/testing";
import { timetableFile } from "~/lib/files/saved";
import { linkOf } from "~/lib/links/writing";
import { toast } from "~/lib/ohmtools/toasts";
import { PROFILES } from "~/lib/storage";
import { byAnotherTab, createServer } from "~/state/catalog.testing";
import { ImportPopup } from "./import-popup";

const PATH = "timetables/BEI3.timetable";
const LINKED = timetable("BEI3", [lesson("MA3")]);
const LINK = linkOf(profile("", [LINKED]), "https://zeiteisen.example.org/");

const dialog = page.getByRole("dialog", { name: "Profil importieren" });
const confirm = dialog.getByRole("button", { name: "Importieren" });
const REFUSED = "Kein gültiger Link und keine gültige Profildatei.";
const namesIn = (app: ReturnType<typeof renderApp>) =>
  app.profiles.all().map(({ name }) => name);

beforeEach(async () => {
  // One of the test before would lie over the button.
  toast.dismiss();
  await page.viewport(1000, 800);
});

/** The dialog stands in its second step. */
async function open() {
  const server = createServer({
    [PATH]: JSON.parse(timetableFile(LINKED).text),
  });
  server.hold(PATH);
  const app = renderApp({ profiles: [profile("Vorher")] }, ImportPopup);
  app.later()!.catalog.change({ mode: "auto" });
  app.open.show({ kind: "import", link: LINK });
  await expect.element(dialog).toBeVisible();
  return { app, server };
}

/** The import is pressed, and the server keeps back the timetable of the link. */
async function start() {
  const { app, server } = await open();
  await dialog.getByRole("textbox").fill("Mias Plan");
  await confirm.click();
  await expect.poll(() => server.asked).toContain(PATH);
  return { app, server };
}

/** The next press that asks for files gets these. */
function pick(...files: { name: string; text: string }[]) {
  const { click } = HTMLInputElement.prototype;
  vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(function (
    this: HTMLInputElement,
  ) {
    if (this.type !== "file") return click.call(this);
    const picked = new DataTransfer();
    for (const { name, text } of files)
      picked.items.add(new File([text], name));
    this.files = picked.files;
    this.dispatchEvent(new Event("change"));
  });
}

it("a refused profile file is said at its button, the link stays as good as it was", async () => {
  const app = renderApp({ profiles: [profile("Vorher")] }, ImportPopup);
  app.open.show({ kind: "import" });
  pick({ name: "Kaputt.profile", text: "{" });
  const choose = dialog.getByRole("button", { name: "Profildatei wählen…" });
  const link = dialog.getByRole("textbox");
  await choose.click();
  await expect.element(dialog.getByRole("alert")).toHaveTextContent(REFUSED);
  await expect.element(choose).toHaveAccessibleDescription(REFUSED);
  await expect.element(link).not.toHaveAttribute("aria-invalid", "true");
  await link.fill("x");
  await expect.element(dialog.getByRole("alert")).not.toBeInTheDocument();
  await dialog.getByRole("button", { name: "Weiter" }).click();
  await expect.element(link).toHaveAttribute("aria-invalid", "true");
  await expect.element(link).toHaveAccessibleDescription(REFUSED);
});

it("a name that is taken is spoken", async () => {
  await open();
  await dialog.getByRole("textbox").fill("vorher");
  await expect
    .element(dialog.getByRole("textbox"))
    .toHaveAccessibleDescription("Es gibt schon ein Profil mit diesem Namen.");
});

it("a refused timetable file says what is wrong with it", async () => {
  await open();
  pick({ name: "Kaputt.timetable", text: '[{"name":1}]' });
  await dialog.getByRole("button", { name: "Dateien hochladen" }).click();
  await expect
    .element(page.getByText(/^\[0\]\.repeat: fehlt · \[0\]\.name: /))
    .toBeVisible();
});

it("what comes after the dialog was closed does nothing", async () => {
  const { app, server } = await start();
  await dialog.getByRole("button", { name: "Abbrechen" }).click();
  await expect.element(dialog).not.toBeInTheDocument();
  await server.letGo();
  expect(namesIn(app)).toEqual(["Vorher"]);
  expect(app.open.popupOf("import").isOpen()).toBe(false);
});

it("its name cannot be changed any more while the timetable loads", async () => {
  const { app, server } = await start();
  const name = dialog.getByRole("textbox");
  (name.element() as HTMLInputElement).select();
  await userEvent.keyboard("{Backspace}");
  await expect.element(name).toHaveValue("Mias Plan");
  await server.letGo();
  expect(namesIn(app)).toEqual(["Vorher", "Mias Plan"]);
});

it("another link does not wait for the one that was left", async () => {
  const { app, server } = await open();
  app.open.show({ kind: "import" });
  const field = dialog.getByRole("textbox");
  const next = dialog.getByRole("button", { name: "Weiter" });
  await field.fill(LINK!);
  await next.click();
  await confirm.click();
  await expect.poll(() => server.asked).toContain(PATH);
  await dialog.getByRole("button", { name: "Zurück" }).click();
  await next.click();
  await expect.element(confirm).toBeEnabled();
  await field.fill("Mias Plan");
  await server.letGo();
  await expect.element(field).toHaveValue("Mias Plan");
  expect(namesIn(app)).toEqual(["Vorher"]);
});

it("waits for the new index where the last one did not have the timetable", async () => {
  const files = { [PATH]: JSON.parse(timetableFile(LINKED).text) };
  const server = createServer({});
  const app = renderApp({ mode: "auto" }, ImportPopup);
  const { catalog } = app.later()!;
  await expect.poll(() => catalog.isSearching()).toBe(false);
  server.serve(files);
  server.hold("index.json");
  app.open.show({ kind: "import", link: LINK });
  await expect.element(dialog.getByText("Katalog wird geladen…")).toBeVisible();
  await server.letGo();
  await expect.element(confirm).toBeEnabled();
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
  byAnotherTab(PROFILES, [profile("Vorher"), profile("Mias Plan")])();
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
