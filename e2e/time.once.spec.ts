import { App, expect, test } from "./app";
import {
  BEI3,
  DATES,
  NOW,
  dated,
  profile,
  subject,
  timetable,
  weekly,
} from "./data";
import {
  calendarEntries,
  comeBackAt,
  exportCalendar,
  oneOfEachRhythm,
  weekButton,
} from "./time";

const PLAN_A = profile("Plan A", [BEI3]);

for (const [now, week, view] of [
  ["2026-10-21T10:00:00+02:00", "Diese Woche KW 43", "Woche"],
  ["2026-10-24T23:59:00+02:00", "Diese Woche KW 43", "Woche"],
  ["2026-10-25T00:00:00+02:00", "Nächste Woche KW 44", "Woche"],
  ["2026-10-26T00:00:00+01:00", "Diese Woche KW 44", "Woche"],
  // The lectures begin on the Monday after this Sunday
  ["2026-10-03T12:00:00+02:00", null, "Allgemein"],
  ["2026-10-04T12:00:00+02:00", "Nächste Woche KW 41", "Woche"],
  // They end on this Friday
  ["2027-01-22T23:59:00+01:00", "Diese Woche KW 3", "Woche"],
  ["2027-01-23T00:00:00+01:00", null, "Allgemein"],
] as const)
  test.describe(`at ${now}`, () => {
    test.use({ now });
    test(`the app opens on ${week ?? "the general view"}`, async ({ app }) => {
      await app.open({ profiles: [PLAN_A] });
      await expect(app.tab(view)).toHaveAttribute("aria-selected", "true");
      if (week) await expect(weekButton(app, new RegExp(week))).toBeVisible();
    });
  });

test("without semester dates the general view comes first", async ({ app }) => {
  await app.open({ profiles: [PLAN_A], dates: null });
  await expect(app.tab("Allgemein")).toHaveAttribute("aria-selected", "true");
});

test("every rhythm meets in its weeks", async ({ app }) => {
  await app.open({
    profiles: [profile("Plan A", [timetable("T", oneOfEachRhythm)])],
    dates: { ...DATES, events: [] },
  });
  // Week 43: the fourth of the university's semester
  for (const [week, meeting] of [
    ["KW 43", ["U", "G2"]],
    ["KW 44", ["G", "U1"]],
    ["KW 45", ["U", "G1"]],
    ["KW 46", ["G", "U2"]],
    ["KW 47", ["U", "G2"]],
  ] as const) {
    await expect(weekButton(app, new RegExp(week))).toBeVisible();
    for (const type of ["G", "U", "G1", "G2", "U1", "U2"])
      await expect(app.block(`X${type} `)).toHaveCount(
        (meeting as readonly string[]).includes(type) ? 1 : 0,
      );
    for (const type of ["A", "SH1", "SH2"])
      await expect(app.block(`X${type} `)).toHaveCount(1);
    await app.button("Nächste Woche").click();
  }
});

test.describe("on a Sunday", () => {
  test.use({ now: "2026-10-25T12:00:00+01:00" });

  test("the calendar's “Diese Woche” leads to the week ending, until midnight", async ({
    app,
  }) => {
    await app.open({ profiles: [PLAN_A] });
    await weekButton(app, /KW 44/).click();
    await app.button("Diese Woche", app.dialog).click();
    await expect(weekButton(app, /Diese Woche KW 43/)).toBeVisible();
    await expect(app.block("SEM S")).toBeVisible();
    await comeBackAt(app, "2026-10-25T23:59:00+01:00");
    await expect(weekButton(app, /Diese Woche KW 43/)).toBeVisible();
    await comeBackAt(app, "2026-10-26T00:00:00+01:00");
    await expect(weekButton(app, /Diese Woche KW 44/)).toBeVisible();
  });
});

test("the calendar of the weeks left open over night says that today is today", async ({
  app,
}) => {
  await app.open({ profiles: [PLAN_A] });
  await weekButton(app, /KW 43/).click();
  const today = app.dialog.locator("[aria-current=date]");
  await expect(today).toHaveText("21");
  await comeBackAt(app, "2026-10-22T07:30:00+02:00");
  await expect(today).toHaveText("22");
});

test("a week picked holds until Sunday, also for an app left open", async ({
  app,
}) => {
  await app.open({ profiles: [PLAN_A] });
  await app.button("Nächste Woche").click();
  await app.button("Nächste Woche").click();
  await expect(weekButton(app, /In 2 Wochen KW 45/)).toBeVisible();
  await comeBackAt(app, "2026-10-24T23:59:00+02:00");
  await expect(weekButton(app, /In 2 Wochen KW 45/)).toBeVisible();
  await comeBackAt(app, "2026-10-25T00:00:00+02:00");
  await expect(weekButton(app, /Nächste Woche KW 44/)).toBeVisible();
  await expect(app.button("Zu heute springen")).toBeDisabled();
});

test("an open app moves on by itself within a minute", async ({
  app,
  page,
}) => {
  await page.clock.install({ time: "2026-10-24T23:59:30+02:00" });
  await app.open({ profiles: [PLAN_A] });
  await expect(weekButton(app, /Diese Woche KW 43/)).toBeVisible();
  await page.clock.runFor("01:01");
  await expect(weekButton(app, /Nächste Woche KW 44/)).toBeVisible();
});

test("the week around the new year is KW 53, then KW 1", async ({ app }) => {
  await app.page.clock.setFixedTime("2026-12-31T20:00:00+01:00");
  await app.open({ profiles: [PLAN_A] });
  await expect(
    weekButton(app, /Diese Woche KW 53 · 28\.12\.–3\.1\./),
  ).toBeVisible();
  await app.button("Nächste Woche").click();
  await expect(
    weekButton(app, /Nächste Woche KW 1 · 4\.1\.–10\.1\./),
  ).toBeVisible();
});

test.describe("in English", () => {
  test.use({ locale: "en-US" });
  test("weeks and dates are written the English way", async ({ app, page }) => {
    await app.open({ profiles: [PLAN_A] });
    await expect(
      page.getByRole("button", { name: /This week CW 43 · 10\/19–10\/25/ }),
    ).toBeVisible();
    await expect(app.block("SEM S Sat, 10/24 08:00–09:30")).toBeVisible();
    await app.button("Next week").click();
    await app.button("Next week").click();
    await expect(
      page.getByRole("button", { name: /In 2 weeks CW 45/ }),
    ).toBeVisible();
  });
});

test.describe("on a device in New York", () => {
  test.use({
    timezoneId: "America/New_York",
    // Still Saturday there
    now: "2026-10-25T03:00:00Z",
  });
  test("the week goes by the device's clock, the calendar file by Berlin's", async ({
    app,
  }) => {
    await app.open({ profiles: [PLAN_A] });
    await expect(weekButton(app, /Diese Woche KW 43/)).toBeVisible();
    const { text } = await exportCalendar(app, "Plan A");
    expect(calendarEntries(text)[0]).toMatchObject({
      SUMMARY: "MA3 (SU) · BEI3",
      DTSTART: "20261005T060000Z",
      DTEND: "20261005T073000Z",
    });
  });
});

test.describe("an empty week", () => {
  test("names the next classes and leads to them", async ({ app }) => {
    const later = subject("EXA", {
      repeat: dated(["2027-02-12"], "10:00–11:30"),
    });
    await app.open({
      profiles: [profile("Plan A", [timetable("T", [later])])],
    });
    await expect(
      app.grid.getByText("Die nächsten Termine sind ab Fr., 12.2."),
    ).toBeVisible();
    await app.button("Zur Woche ab 8.2.").click();
    await expect(weekButton(app, /KW 6/)).toBeVisible();
    await expect(app.block("EXA")).toBeVisible();
    await app.button("Nächste Woche").click();
    await expect(
      app.grid.getByText("Danach folgen keine Termine mehr."),
    ).toBeVisible();
  });

  test("finds classes more than a year ahead", async ({ app }) => {
    const later = subject("EXA", { repeat: dated(["2027-12-01"]) });
    await app.open({
      profiles: [profile("Plan A", [timetable("T", [later])])],
    });
    await expect(app.button("Zur Woche ab 29.11.")).toBeVisible({
      timeout: 2000,
    });
  });

  test("names the week where the class has no date", async ({ app }) => {
    const block = subject("BLK", {
      repeat: weekly("other", "G", "08:00–09:30"),
    });
    await app.open({
      profiles: [profile("Plan A", [timetable("T", [block])])],
    });
    await expect(
      app.grid.getByText("Die nächsten Termine sind in der Woche ab 26.10."),
    ).toBeVisible();
  });
});

test.describe("the calendar file", () => {
  test("holds one entry for each date, none on days without lectures", async ({
    app,
  }) => {
    await app.open({
      profiles: [PLAN_A],
      dates: { ...DATES, lectureEnd: "2026-11-06" },
    });
    const { name, text } = await exportCalendar(app, "Plan A");
    expect(name).toBe("Plan A.ics");
    // MA3 5, its two groups 4 each (3.11. is free), PHY 5, PHY Pr 3 and 2, SEM 1
    await expect(
      app.toasts.getByText("24 Kalendereinträge gespeichert."),
    ).toBeVisible();
    const entries = calendarEntries(text);
    expect(entries).toHaveLength(24);
    expect(entries.map(({ DTSTART }) => DTSTART)).not.toContain(
      "20261103T090000Z",
    );
    expect(new Set(entries.map(({ UID }) => UID)).size).toBe(24);
    expect(text).toMatch(
      /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n[^]*X-WR-CALNAME:Plan A\r\n[^]*END:VCALENDAR\r\n$/,
    );
    expect(text.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
    expect(entries[0].DTSTAMP).toBe("20261021T080000Z");
  });

  test("says how many classes have no weekday, and one entry in the singular", async ({
    app,
  }) => {
    await app.open({
      profiles: [
        profile("Plan A", [
          timetable("T", [
            subject("SEM", { repeat: dated(["2026-10-24"]) }),
            subject("BLK", { repeat: weekly("other", "A", "08:00–09:30") }),
          ]),
        ]),
      ],
    });
    const { text } = await exportCalendar(app, "Plan A");
    expect(calendarEntries(text)).toHaveLength(1);
    await expect(
      app.toasts.getByText("1 Kalendereintrag gespeichert."),
    ).toBeVisible();
    await expect(
      app.toasts.getByText(
        "1 Lehrveranstaltung hat keinen festen Wochentag und fehlt in der Datei.",
      ),
    ).toBeVisible();
    await expect(
      app.toasts.getByText(/Block, n\. V\. oder Samstag: BLK \(SU\)\./),
    ).toBeVisible();
  });

  test("says of a single class without a weekday how it gets into the file, in the singular", async ({
    app,
  }) => {
    await app.open({
      profiles: [
        profile("Plan A", [
          timetable("T", [
            subject("SEM", { repeat: dated(["2026-10-24"]) }),
            subject("BLK", { repeat: weekly("other", "A", "08:00–09:30") }),
          ]),
        ]),
      ],
    });
    await exportCalendar(app, "Plan A");
    await expect(app.toasts.getByText(/BLK \(SU\)\./)).toHaveText(
      /Mit festem Datum .* kommt sie in die Datei\.$/,
    );
  });

  test("without anything in it is not written, a message says so", async ({
    app,
    page,
  }) => {
    await app.open({
      profiles: [
        profile("Plan A", [
          timetable("T", BEI3.subjects.subjects, {
            off: [0, 1, 2, 3, 4, 5, 6],
          }),
        ]),
      ],
    });
    await app.press(page.getByRole("button", { name: "Plan A" }));
    await app.press(app.button(/\.ics/, app.dialog));
    await expect(
      app.toasts.getByText("In diesem Zeitraum gibt es nichts zu exportieren."),
    ).toBeVisible();
  });

  test("no line of it is longer than 75 bytes", async ({ app }) => {
    const long = subject("Übung zu Größenänderungen ".repeat(6).trim(), {
      repeat: dated(
        ["2026-10-24"],
        "08:00–09:30",
        "Ä".repeat(90),
        "🎓".repeat(50),
      ),
    });
    await app.open({ profiles: [profile("Plan A", [timetable("T", [long])])] });
    const { text } = await exportCalendar(app, "Plan A");
    const lines = text.split("\r\n");
    expect(
      Math.max(...lines.map((line) => Buffer.byteLength(line))),
    ).toBeLessThanOrEqual(75);
    // No sign is cut in two
    expect(text).not.toContain("\uFFFD");
    expect(calendarEntries(text)[0].LOCATION).toBe("Ä".repeat(90));
  });
});

test("without semester dates the calendar file asks for its span", async ({
  app,
}) => {
  await app.open({ profiles: [PLAN_A], dates: null });
  await app.button(/Plan A/).click();
  await app.button(/\.ics/, app.dialog).click();
  const asked = app.page.getByRole("dialog", { name: "Kalender exportieren" });
  const from = asked.getByLabel("Beginn");
  const to = asked.getByLabel("Ende");
  const save = app.button("Exportieren", asked);
  await expect(from).toHaveValue("2026-10-21");
  await expect(to).toHaveValue("2027-02-21");
  await to.fill("2026-10-20");
  await expect(asked.getByText("Das Ende liegt vor dem Beginn.")).toBeVisible();
  await expect(save).toBeDisabled();
  await from.fill("2026-10-20");
  // Both ends count: on this Tuesday two groups meet
  const { text } = await app.download(save);
  expect(calendarEntries(text).map(({ DTSTART }) => DTSTART)).toEqual([
    "20261020T080000Z",
    "20261020T120000Z",
  ]);
});

test("a device that travels west keeps the week picked", async ({
  browser,
  baseURL,
}) => {
  // Chromium changes the zone once, so this one starts with the machine's own.
  const context = await browser.newContext({
    baseURL,
    locale: "de-DE",
    timezoneId: undefined,
  });
  await context.clock.setFixedTime(NOW);
  await context.route("**/catalog/**", (route) =>
    route.fulfill({ status: 404 }),
  );
  const app = new App(await context.newPage(), false);
  const picked = weekButton(app, /KW 44 · 26\.10\.–1\.11\./);
  await app.open({ profiles: [PLAN_A] });
  await app.button("Nächste Woche").click();
  await expect(picked).toBeVisible();
  const device = await context.newCDPSession(app.page);
  await device.send("Emulation.setTimezoneOverride", {
    timezoneId: "Pacific/Honolulu",
  });
  expect(
    await app.page.evaluate(
      () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    ),
  ).toBe("Pacific/Honolulu");
  await comeBackAt(app, "2026-10-21T10:01:00+02:00");
  await expect(picked).toBeVisible();
  await expect(app.block("PHY Pr · 2.2")).toBeVisible();
  await context.close();
});

test.describe("days without lectures", () => {
  test.use({ now: "2026-11-04T10:00:00+01:00" });
  test("take weekly classes away, never a listed date", async ({ app }) => {
    await app.open({
      profiles: [
        profile("Plan A", [
          timetable("T", [
            subject("WEEKLY", {
              repeat: weekly("tuesday", "A", "08:00–09:30"),
            }),
            subject("LISTED", { repeat: dated(["2026-11-03"], "10:00–11:30") }),
            subject("MONDAY", { repeat: weekly("monday", "A", "08:00–09:30") }),
          ]),
        ]),
      ],
    });
    await expect(app.block("LISTED")).toBeVisible();
    await expect(app.block("MONDAY")).toBeVisible();
    await expect(app.block("WEEKLY")).toHaveCount(0);
  });
});
