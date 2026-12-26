import { expect, test } from "./app";
import { BEI3, profile } from "./data";
import { calendarEntries, exportCalendar } from "./time";

test("a profile is saved as a calendar file", async ({ app }) => {
  await app.open({ profiles: [profile("Größe A", [BEI3])] });
  const { name, text } = await exportCalendar(app, "Größe A");
  expect(name).toBe("Größe A.ics");
  expect(
    calendarEntries(text).find(({ SUMMARY }) => SUMMARY.startsWith("SEM")),
  ).toMatchObject({
    SUMMARY: "SEM (S) · BEI3",
    DTSTART: "20261024T060000Z",
    DTEND: "20261024T073000Z",
  });
});
