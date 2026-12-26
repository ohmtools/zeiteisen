import { expect, test, type App, WITHOUT_MOTION } from "./app";
import { BEI3, profile } from "./data";
import { comeBackAt, weekButton } from "./time";

test.use(WITHOUT_MOTION);

const shownDay = (app: App) =>
  app.page
    .getByRole("tablist", { name: "Tag" })
    .getByRole("tab", { selected: true });
const open = (app: App) => app.open({ profiles: [profile("Plan A", [BEI3])] });

for (const [now, day, week] of [
  ["2026-10-21T18:59:00+02:00", "Mi21", 43],
  ["2026-10-21T19:00:00+02:00", "Do22", 43],
  ["2026-10-23T19:00:00+02:00", "Sonst.", 43],
  ["2026-10-24T09:00:00+02:00", "Sonst.", 43],
  ["2026-10-24T22:00:00+02:00", "Sonst.", 43],
  ["2026-10-25T09:00:00+01:00", "Mo26", 44],
  ["2026-10-25T22:00:00+01:00", "Mo26", 44],
] as const)
  test.describe(`at ${now}`, () => {
    test.use({ now });
    test(`a phone opens on ${day} of week ${week}`, async ({ app }) => {
      await open(app);
      await expect(shownDay(app)).toHaveText(day);
      await expect(weekButton(app, new RegExp(`KW ${week}`))).toBeVisible();
      await expect(app.button("Zu heute springen")).toBeDisabled();
    });
  });

test("an app resumed later shows the day a fresh start would", async ({
  app,
}) => {
  await open(app);
  await expect(shownDay(app)).toHaveText("Mi21");
  await comeBackAt(app, "2026-10-21T19:00:00+02:00");
  await expect(shownDay(app)).toHaveText("Do22");
  await comeBackAt(app, "2026-10-25T08:00:00+01:00");
  await expect(shownDay(app)).toHaveText("Mo26");
});

test("a day picked holds until 19:00", async ({ app }) => {
  await open(app);
  await app.showDay("Mo");
  await expect(app.button("Zu heute springen")).toBeEnabled();
  await comeBackAt(app, "2026-10-21T18:59:00+02:00");
  await expect(shownDay(app)).toHaveText("Mo19");
  await comeBackAt(app, "2026-10-21T19:00:00+02:00");
  await expect(shownDay(app)).toHaveText("Do22");
  await expect(app.button("Zu heute springen")).toBeDisabled();
});

test("in another week 19:00 changes nothing, Sunday does", async ({ app }) => {
  await open(app);
  await app.button("Nächste Woche").tap();
  await expect(shownDay(app)).toHaveText("Mi28");
  await comeBackAt(app, "2026-10-21T19:00:00+02:00");
  await expect(shownDay(app)).toHaveText("Mi28");
  await comeBackAt(app, "2026-10-24T23:59:00+02:00");
  await expect(shownDay(app)).toHaveText("Mi28");
  await comeBackAt(app, "2026-10-25T00:00:00+02:00");
  await expect(shownDay(app)).toHaveText("Mo26");
});

test("a day picked goes along to the next week, “Zu heute springen” takes both back", async ({
  app,
}) => {
  await open(app);
  await app.showDay("Fr");
  await app.button("Nächste Woche").tap();
  await expect(shownDay(app)).toHaveText("Fr30");
  await app.button("Zu heute springen").tap();
  await expect(shownDay(app)).toHaveText("Mi21");
});
