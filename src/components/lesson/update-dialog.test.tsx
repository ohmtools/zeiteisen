import { flush } from "solid-js";
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from "vitest";
import { page } from "vitest/browser";

import { storedLesson } from "~/lib/model/lesson";
import { lesson, profile, timetable } from "~/lib/model/testing";
import { PROFILES } from "~/lib/storage";
import {
  byAnotherTab,
  closeTabs,
  createServer,
  indexFor,
  refuse,
  settled,
} from "~/state/catalog.testing";
import { renderDialogs, seenBy } from "./testing";

const PATH = "timetables/EI/BEI3.timetable";
const NEWER = [lesson("MA3"), lesson("PHY")].map(storedLesson);
const given = profile("Plan A", [
  timetable("BEI3", [lesson("MA3")], {
    origin: { kind: "catalog", path: "EI/BEI3.timetable" },
  }),
]);
const dialog = page.getByRole("dialog", { name: "Update für BEI3" });
const button = (name: string) =>
  dialog.getByRole("button", { name, exact: true });

beforeEach(() => page.viewport(1000, 800));
afterEach(() => void vi.mocked(fetch).mockRestore());

async function open(server: ReturnType<typeof createServer>) {
  const onStored = vi.fn();
  const app = renderDialogs(
    given,
    ({ open }) =>
      open.show({
        kind: "update",
        about: { profile: "Plan A", timetable: "BEI3" },
        onStored,
      }),
    "auto",
  );
  await expect.poll(() => server.asked).toContain("index.json");
  await settled();
  await page.getByRole("button", { name: "Öffnen" }).click();
  await expect.element(dialog).toBeVisible();
  return { app, onStored };
}

it("the catalog read again meanwhile neither closes it nor loads the file again", async () => {
  const server = createServer({ [PATH]: NEWER });
  server.hold(PATH);
  const { app, onStored } = await open(server);
  await expect.element(button("Übernehmen")).toBeDisabled();
  dispatchEvent(new Event("online"));
  await expect
    .poll(() => server.asked.filter((path) => path === "index.json"))
    .toHaveLength(2);
  await settled();
  await server.letGo();
  await button("Übernehmen").click();
  await expect.element(dialog).not.toBeInTheDocument();
  flush();
  expect(server.asked.filter((path) => path === PATH)).toHaveLength(1);
  expect(app.profiles.open().timetables[0].entries).toHaveLength(2);
  expect(onStored).toHaveBeenCalledOnce();
});

it("once loaded, it can be taken without the catalog", async () => {
  const server = createServer({ [PATH]: NEWER });
  const { app } = await open(server);
  await expect.element(button("Übernehmen")).toBeEnabled();
  server.fail();
  dispatchEvent(new Event("offline"));
  await settled();
  await button("Übernehmen").click();
  await expect.element(dialog).not.toBeInTheDocument();
  expect(app.profiles.open().timetables[0].entries).toHaveLength(2);
});

it("what it says stays while it closes", async () => {
  await open(createServer({ [PATH]: NEWER }));
  await expect.element(button("Übernehmen")).toBeEnabled();
  const texts = seenBy(
    () => document.querySelector("[role=dialog]")?.textContent,
  );
  await button("Übernehmen").click();
  await expect.element(dialog).not.toBeInTheDocument();
  expect(texts.stop().filter(Boolean)).toHaveLength(1);
});

it("the catalog gone while the file loads: it says that it did not come", async () => {
  const server = createServer({});
  server.serve({}, undefined, indexFor({ [PATH]: NEWER }));
  server.hold(PATH);
  await open(server);
  server.serve({});
  dispatchEvent(new Event("online"));
  await expect
    .poll(() => server.asked.filter((path) => path === "index.json"))
    .toHaveLength(2);
  await settled();
  await expect.element(dialog).toBeVisible();
  await server.letGo();
  await expect
    .element(
      page.getByText(`${PATH} konnte nicht aus dem Katalog geladen werden.`),
    )
    .toBeInTheDocument();
  await expect.element(dialog).not.toBeInTheDocument();
});

it("taken in another tab it closes, and stays closed when that is undone", async () => {
  const { app } = await open(createServer({ [PATH]: NEWER }));
  await expect.element(button("Übernehmen")).toBeEnabled();
  byAnotherTab(PROFILES, [
    profile("Plan A", [
      timetable("BEI3", [lesson("MA3"), lesson("PHY")], {
        origin: given.timetables[0].origin,
      }),
    ]),
  ])();
  await expect.element(dialog).not.toBeInTheDocument();
  byAnotherTab(PROFILES, [given])();
  await settled();
  expect(app.profiles.open().timetables[0].entries).toHaveLength(1);
  expect(app.open.popup()).toBeUndefined();
  await expect.element(dialog).not.toBeInTheDocument();
});

it.fails(
  "an update that the browser refuses to store is not told as done",
  async () => {
    const { app } = await open(createServer({ [PATH]: NEWER }));
    await expect.element(button("Übernehmen")).toBeEnabled();
    onTestFinished(closeTabs);
    refuse();
    await button("Übernehmen").click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(app.profiles.open().timetables[0].entries).toHaveLength(2);
    await expect
      .element(
        page.getByText("Nur in diesem Tab geändert, nicht gespeichert."),
        {
          timeout: 3000,
        },
      )
      .toBeVisible();
    await expect
      .element(page.getByText("„BEI3“ aktualisiert."))
      .not.toBeInTheDocument();
  },
);
