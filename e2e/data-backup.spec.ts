import { expect, test } from "./app";
import { profile, subject, timetable, weekly } from "./data";
import {
  file,
  FULL,
  FULL_BACKUP,
  leaveRoom,
  PLAN_A,
  popup,
  refuse,
} from "./data-tools";
import { storage } from "./start";

const NEW = {
  ...FULL_BACKUP,
  profiles: [
    profile("Aus der Sicherung", [
      timetable("NEU", [
        subject("RT", { repeat: weekly("wednesday", "A", "12:00–13:30") }),
      ]),
    ]),
  ],
  active: "Aus der Sicherung",
  notes: "neu",
};

test("a backup is saved and brings everything back on another device", async ({
  app,
}) => {
  await app.open(FULL);
  await app.openSettings("Sicherung");
  const backup = await app.download(app.button("Sicherung speichern"));
  expect(backup.name).toBe("zeiteisen-2026-10-21.backup");

  await app.open({ dates: null });
  await app.openSettings("Sicherung");
  await app.upload(app.button("Sicherung laden…"), backup);
  const question = popup(app, "Sicherung laden?");
  await app.press(app.button("Laden und ersetzen", question));
  await expect(app.block("PHY SU")).toBeVisible();
  await expect(question).toHaveCount(0);
  await app.openSettings("Sicherung");
  const again = await app.download(app.button("Sicherung speichern"));
  expect(JSON.parse(again.text)).toEqual(FULL_BACKUP);
});

test("a backup that does not fit into the storage changes nothing and says so", async ({
  app,
  page,
}) => {
  await app.open(FULL);
  await expect(app.block("PHY SU")).toBeVisible();
  await expect.poll(() => app.stored("tt.catalog.v1")).not.toBeNull();
  const before = await storage(page);
  await leaveRoom(page, 500);
  await app.openSettings("Sicherung");
  await app.upload(
    app.button("Sicherung laden…"),
    file("voll.backup", { ...NEW, notes: "x".repeat(20_000) }),
  );
  await app.press(app.button("Laden und ersetzen"));
  await expect(
    app.toasts.getByText(
      "Dein Browser hat das Speichern der Sicherung abgelehnt. Es wurde nichts geändert.",
    ),
  ).toBeVisible();
  await expect(popup(app, "Sicherung laden?")).toHaveCount(0);
  expect(await storage(page)).toEqual(before);
  await page.reload();
  await expect(app.block("PHY SU")).toBeVisible();
});

test("a second tab goes along with a loaded backup and writes nothing old over it", async ({
  app,
  context,
}) => {
  await app.open(FULL);
  const other = app.inTab(await context.newPage());
  await other.page.goto("/");
  await expect(other.block("PHY SU")).toBeVisible();

  await app.openSettings("Sicherung");
  await app.upload(app.button("Sicherung laden…"), file("neu.backup", NEW));
  await app.press(app.button("Laden und ersetzen"));
  await expect(app.block("RT SU")).toBeVisible();
  await expect(other.block("RT SU")).toBeVisible();
  await expect(other.block("PHY SU")).toHaveCount(0);
  expect(JSON.parse((await app.stored("tt.profiles.v1"))!)).toEqual(
    NEW.profiles,
  );
  expect(await app.stored("tt.active.v1")).toBe('"Aus der Sicherung"');
  expect(await app.stored("tt.notes.v1")).toBe('"neu"');
});

test("a second tab lets go of what it could not store, also where the backup holds the same as before", async ({
  app,
  context,
}) => {
  await app.open(FULL);
  const other = app.inTab(await context.newPage());
  await other.page.goto("/");
  await expect(other.block("PHY SU")).toBeVisible();
  await refuse(other.page, { write: ["*"] });
  await other.press(other.button("Profil gegen Änderungen sperren"));
  const unlock = other.button("Profil für Änderungen entsperren");
  await expect(unlock).toBeVisible();

  await app.openSettings("Sicherung");
  const { text } = await app.download(app.button("Sicherung speichern"));
  await app.upload(app.button("Sicherung laden…"), {
    name: "gleich.backup",
    text,
  });
  await app.press(app.button("Laden und ersetzen"));
  await expect(unlock).toHaveCount(0);
});

test("a second tab keeps its profiles when a backup is refused", async ({
  app,
  context,
  page,
}) => {
  await app.open(FULL);
  const other = app.inTab(await context.newPage());
  await other.page.goto("/");
  await expect(other.block("PHY SU")).toBeVisible();
  const before = await app.stored("tt.profiles.v1");
  await leaveRoom(page, 500);
  await app.openSettings("Sicherung");
  await app.upload(
    app.button("Sicherung laden…"),
    file("voll.backup", { ...NEW, notes: "x".repeat(20_000) }),
  );
  await app.press(app.button("Laden und ersetzen"));
  await expect(app.toasts.getByText(/Es wurde nichts geändert/)).toBeVisible();
  // The other tab changes something of its own: what it writes is what it holds.
  await other.openPanel("Gruppen");
  await other.press(other.button("2.2"));
  await expect.poll(() => app.stored("tt.profiles.v1")).not.toBe(before);
  const profiles = JSON.parse((await app.stored("tt.profiles.v1"))!);
  expect(profiles.map(({ name }: { name: string }) => name)).toEqual([
    PLAN_A.name,
    "Plan B",
  ]);
  expect(profiles[0].timetables[0].subjects.subjects).toHaveLength(7);
});

test("a second tab keeps the profile that it has open when a backup is refused", async ({
  app,
  context,
  page,
}) => {
  await app.open({ ...FULL, active: "Plan B" });
  const other = app.inTab(await context.newPage());
  await other.page.goto("/");
  const planB = other.button("Plan B: Profil wechseln und exportieren");
  await expect(planB).toBeVisible();
  await leaveRoom(page, 500);
  await app.openSettings("Sicherung");
  await app.upload(
    app.button("Sicherung laden…"),
    file("voll.backup", { ...NEW, notes: "x".repeat(20_000) }),
  );
  await app.press(app.button("Laden und ersetzen"));
  await expect(app.toasts.getByText(/Es wurde nichts geändert/)).toBeVisible();
  // What it is told of afterwards comes after all of the refused backup.
  await page.evaluate(() => localStorage.setItem("tt.notes.v1", '"Blatt 9"'));
  await other.openPanel("Notizen");
  await expect(other.page.getByText("Blatt 9")).toBeVisible();
  await expect(planB).toBeVisible();
});
