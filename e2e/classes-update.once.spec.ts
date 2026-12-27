import { expect, test as base, type App } from "./app";
import { Editor, FROM_CATALOG, storedTimetables } from "./classes";
import {
  dated,
  hashOf,
  profile,
  subject,
  timetable,
  weekly,
  type Subject,
} from "./data";

const FILE = "timetables/EI/BEI3.timetable";
const at = (day: string, times = "08:00–09:30", room = "", person = "") =>
  weekly(day, "A", times, room, person);

const BEFORE: Subject[] = [
  subject("SAME", {}),
  subject("ROOM", { repeat: at("monday", "08:00–09:30", "KA.999") }),
  subject("MOVED", { kind: ["SU", "Ue"], group: "2.1" }),
  subject("DATES", { repeat: dated(["2026-10-24"]) }),
  subject("WEEKLY", { repeat: at("tuesday") }),
  subject("WORDS", {}),
  subject("OLD", { kind: ["Pr"], group: "2.2", repeat: at("friday") }),
];
const AFTER: Subject[] = [
  subject("SAME", {}),
  subject("ROOM", { repeat: at("monday", "08:00–09:30", "KA.101", "Koch") }),
  subject("MOVED", {
    kind: ["SU", "Ue"],
    group: "2.1",
    repeat: weekly("friday", "G", "14:00–15:30"),
  }),
  subject("DATES", { repeat: dated(["2026-10-31"]) }),
  subject("WEEKLY", { repeat: dated(["2026-10-31"]) }),
  subject("WORDS", { note: "Aula", onDemand: true, degreeProgram: "B-EI" }),
  subject("NEW", { repeat: weekly("friday", "G1", "08:00–09:30") }),
  subject("NEW2", { repeat: dated(["2026-10-17", "2026-10-24"]) }),
];

const test = base.extend<{ editor: Editor }>({
  editor: async ({ app }, provide) => provide(new Editor(app)),
});
test.use({ catalog: { [FILE]: AFTER } });

const from = (subjects: Subject[], given = {}) =>
  timetable("BEI3", subjects, { origin: FROM_CATALOG, ...given });
const offer = (app: App) => app.button("Update für BEI3 verfügbar");
const dialog = (app: App) =>
  app.page.getByRole("dialog", { name: "Update für BEI3" });
const openUpdate = async (app: App) => {
  await app.openPanel("Gruppen");
  await app.press(offer(app));
  await expect(dialog(app)).toBeVisible();
};
const line = (app: App, text: string) =>
  dialog(app).getByText(text, { exact: true });

test("the button of an update has the name of what it opens", async ({
  app,
}) => {
  await app.open({ profiles: [profile("Plan A", [from(BEFORE)])] });
  await app.openPanel("Gruppen");
  await app.press(app.button(/ für BEI3 verfügbar$/));
  const title = dialog(app).getByRole("heading", { level: 2 });
  await expect(title).toHaveText("Update für BEI3");
  await title.press("Escape");
  await expect(app.button("Update für BEI3 verfügbar")).toBeVisible();
});

test("an update says what is new, different and gone", async ({ app }) => {
  await app.open({ profiles: [profile("Plan A", [from(BEFORE)])] });
  await openUpdate(app);
  await expect(
    line(app, `Der Katalog bietet eine neue Version von ${FILE}.`),
  ).toBeVisible();
  await expect(
    line(app, "1 Lehrveranstaltung bleibt unverändert."),
  ).toBeVisible();
  const lists = dialog(app).getByRole("list");
  await expect(lists).toHaveCount(3);
  await expect(lists.nth(0).getByRole("listitem")).toHaveText([
    "NEW:SU · Fr 08:00–09:30 · G1",
    "NEW2:SU · 2 Termine ab Sa., 17.10. 08:00–09:30",
  ]);
  await expect(lists.nth(1).getByRole("listitem")).toHaveText([
    "ROOM · SURaum KA.999 → KA.101Lehrperson – → Koch",
    "MOVED · SU, Ue · 2.1Wöchentlich → Gerade KalenderwochenMo → Fr08:00–09:30 → 14:00–15:30",
    "DATES · SUTermine geändert",
    "WEEKLY · SUWöchentlich → An einzelnen Terminen",
    "WORDS · SUNotiz geändert„Nur auf Anfrage“ geändertStudiengang – → B-EI",
  ]);
  await expect(lists.nth(2).getByRole("listitem")).toHaveText([
    "OLD:Pr:2.2 · Fr 08:00–09:30",
  ]);
  for (const [i, heading] of ["Neu", "Geändert", "Entfällt"].entries()) {
    const top = (await line(app, heading).boundingBox())!.y;
    expect(top).toBeLessThan((await lists.nth(i).boundingBox())!.y);
  }
});

test("taken over, it keeps what is switched off and unchanged", async ({
  app,
}) => {
  await app.open({
    profiles: [
      profile("Plan A", [
        from(BEFORE, { off: [0, 1], rejected: ["12345678"] }),
      ]),
    ],
  });
  await openUpdate(app);
  await app.button("Übernehmen", dialog(app)).click();
  await expect(dialog(app)).toHaveCount(0);
  await expect(app.toasts.getByText("„BEI3“ aktualisiert.")).toBeVisible();
  await expect(offer(app)).toHaveCount(0);
  await expect
    .poll(() => storedTimetables(app))
    .toEqual([from(AFTER, { off: [0], rejected: ["12345678"] })]);
});

test("rejected, it is not offered again; put off, it is", async ({ app }) => {
  await app.open({ profiles: [profile("Plan A", [from(BEFORE)])] });
  await openUpdate(app);
  await app.button("Später", dialog(app)).click();
  await expect(dialog(app)).toHaveCount(0);
  await expect(offer(app)).toBeVisible();
  await openUpdate(app);
  await app.button("Ablehnen", dialog(app)).click();
  await expect(dialog(app)).toHaveCount(0);
  await expect(offer(app)).toHaveCount(0);
  await expect
    .poll(() => storedTimetables(app))
    .toEqual([from(BEFORE, { rejected: [hashOf(AFTER)] })]);
});

test("locked meanwhile by another tab, it is only shown", async ({
  app,
  context,
}) => {
  await app.open({ profiles: [profile("Plan A", [from(BEFORE)])] });
  await openUpdate(app);
  await expect(app.button("Übernehmen", dialog(app))).toBeEnabled();
  const other = await context.newPage();
  await other.goto("/");
  await other.evaluate(
    (profiles) => localStorage.setItem("tt.profiles.v1", profiles),
    JSON.stringify([profile("Plan A", [from(BEFORE)], true)]),
  );
  await expect(app.button("Übernehmen", dialog(app))).toBeDisabled();
  await expect(app.button("Ablehnen", dialog(app))).toBeDisabled();
  await expect(line(app, "Termine geändert")).toBeVisible();
  await app.button("Später", dialog(app)).click();
  await expect(dialog(app)).toHaveCount(0);
});

test.describe("a long update", () => {
  const many = (name: string, count: number, room = "") =>
    Array.from({ length: count }, (_, i) =>
      subject(`${name}${i + 10}`, {
        repeat: at("monday", "08:00–09:30", room),
      }),
    );
  test.use({
    catalog: { [FILE]: [...many("NEW", 6), ...many("CHANGED", 12, "KA.1")] },
  });

  test("names five new, ten changed and five dropped ones, and counts the rest", async ({
    app,
  }) => {
    await app.open({
      profiles: [
        profile("Plan A", [from([...many("CHANGED", 12), ...many("OLD", 9)])]),
      ],
    });
    await openUpdate(app);
    await expect(
      line(app, "0 Lehrveranstaltungen bleiben unverändert."),
    ).toBeVisible();
    const lists = dialog(app).getByRole("list");
    const items = (i: number) => lists.nth(i).getByRole("listitem");
    await expect(items(0)).toHaveCount(6);
    await expect(items(0).last()).toHaveText("…und 1 weitere");
    await expect(items(1)).toHaveCount(11);
    await expect(items(1).last()).toHaveText("…und 2 weitere");
    await expect(items(2)).toHaveCount(6);
    await expect(items(2).last()).toHaveText("…und 4 weitere");
  });
});

test("an unreadable file is reported and the dialog closes", async ({
  app,
  context,
}) => {
  await app.open({ profiles: [profile("Plan A", [from(BEFORE)])] });
  await app.openPanel("Gruppen");
  await expect(offer(app)).toBeVisible();
  await context.route(`**/catalog/${FILE}*`, (route) =>
    route.fulfill({ json: [{ name: "broken" }] }),
  );
  await offer(app).click();
  await expect(
    app.toasts.getByText(
      `${FILE} konnte nicht aus dem Katalog geladen werden.`,
    ),
  ).toBeVisible();
  await expect(dialog(app)).toHaveCount(0);
  await expect(offer(app)).toBeVisible();
  expect(await storedTimetables(app)).toEqual([from(BEFORE)]);
});

test("while the file loads, only putting it off is possible", async ({
  app,
  context,
}) => {
  await app.open({ profiles: [profile("Plan A", [from(BEFORE)])] });
  await app.openPanel("Gruppen");
  await expect(offer(app)).toBeVisible();
  const answer = Promise.withResolvers<void>();
  await context.route(`**/catalog/${FILE}*`, async (route) => {
    await answer.promise;
    await route.fulfill({ json: AFTER });
  });
  await offer(app).click();
  await expect(line(app, "Neue Version wird geladen…")).toBeVisible();
  await expect(app.button("Übernehmen", dialog(app))).toBeDisabled();
  await expect(app.button("Ablehnen", dialog(app))).toBeDisabled();
  await expect(app.button("Später", dialog(app))).toBeEnabled();
  answer.resolve();
  await expect(app.button("Übernehmen", dialog(app))).toBeEnabled();
  await expect(app.button("Ablehnen", dialog(app))).toBeEnabled();
});

test("taken over in another tab, the dialog closes without a word", async ({
  app,
  context,
}) => {
  await app.open({ profiles: [profile("Plan A", [from(BEFORE)])] });
  await openUpdate(app);
  await expect(app.button("Übernehmen", dialog(app))).toBeEnabled();
  const other = await context.newPage();
  await other.goto("/");
  await other.evaluate(
    (profiles) => localStorage.setItem("tt.profiles.v1", profiles),
    JSON.stringify([profile("Plan A", [from(AFTER)])]),
  );
  await expect(dialog(app)).toHaveCount(0);
  await expect(app.toasts.getByRole("listitem")).toHaveCount(0);
});

test.describe("in English", () => {
  test.use({ locale: "en-US" });

  test("the update speaks English", async ({ app }) => {
    await app.open({ profiles: [profile("Plan A", [from(BEFORE)])] });
    await app.button("Groups").click();
    await app.button("Update available for BEI3").click();
    const box = app.page.getByRole("dialog", { name: "Update for BEI3" });
    for (const text of [
      `The catalog serves a new version of ${FILE}.`,
      "1 class stays as it is.",
      "New",
      "Changed",
      "Dropped",
      "NEW2:SU · 2 dates from Sat, 10/17 08:00–09:30",
      "Room KA.999 → KA.101",
      "Mon → Fri",
    ])
      await expect(box.getByText(text, { exact: true })).toBeVisible();
    await expect(box.getByRole("button")).toHaveText([
      "Later",
      "Reject",
      "Apply",
      "",
    ]);
    await expect(box.getByRole("button").last()).toHaveAccessibleName("Close");
  });
});
