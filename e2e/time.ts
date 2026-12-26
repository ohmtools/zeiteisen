import type { App } from "./app";
import { subject, weekly, type Subject } from "./data";

/** The button that names the week and opens the calendar, by its number or by what it says: "Diese Woche KW 43 …" */
export const weekButton = (app: App, week: number | RegExp) =>
  app.button(
    typeof week === "number" ? new RegExp(`(KW|CW) ${week}\\b`) : week,
  );

/** The app comes back from the background at another time. */
export async function comeBackAt(app: App, now: string) {
  await app.page.clock.setFixedTime(now);
  await app.page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
}

export const oneOfEachRhythm: Subject[] = [
  "A",
  "G",
  "U",
  "G1",
  "G2",
  "U1",
  "U2",
  "SH1",
  "SH2",
].map((type, i) =>
  subject(`X${type}`, {
    repeat: weekly(
      ["monday", "tuesday", "wednesday", "thursday", "friday"][i % 5],
      type,
      i < 5 ? "08:00–09:30" : "10:00–11:30",
    ),
  }),
);

/** The entries of a calendar file, unfolded, by the names of their fields */
export function calendarEntries(text: string) {
  return text
    .replace(/\r\n[\t ]/g, "")
    .split("BEGIN:VEVENT\r\n")
    .slice(1)
    .map((entry) =>
      Object.fromEntries(
        entry
          .slice(0, entry.indexOf("END:VEVENT"))
          .trimEnd()
          .split("\r\n")
          .map((line) => {
            const colon = line.indexOf(":");
            return [line.slice(0, colon), line.slice(colon + 1)];
          }),
      ),
    );
}

export async function exportCalendar(app: App, profile: string) {
  await app.press(app.page.getByRole("button", { name: profile }));
  return app.download(app.button(/\.ics/, app.dialog));
}
