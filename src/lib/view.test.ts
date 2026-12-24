import { describe, expect, it, vi } from "vitest";
import type { SemesterDates } from "@/lib/primitives/meta";
import type { Day } from "@/lib/primitives/subject";
import {
  calendarWeek,
  dayPick,
  defaultView,
  isAtToday,
  openingWeek,
  phoneDay,
  placeInWeek,
  shownDay,
  shownWeek,
  slidePage,
  todayIn,
  weekPick,
  type Picked,
} from "@/lib/view";

const dates: SemesterDates = {
  year: 2025,
  lectureStart: "2025-10-01",
  lectureEnd: "2026-01-31",
  events: [],
};

const at = (iso: string) => new Date(`${iso}T12:00:00`);

describe("defaultView", () => {
  it("opens on the current week inside the lecture period, both ends included", () => {
    expect(defaultView(dates, at("2025-10-01"))).toBe("week");
    expect(defaultView(dates, at("2025-12-10"))).toBe("week");
    expect(defaultView(dates, at("2026-01-31"))).toBe("week");
  });

  it("opens on the general grid before and after the period", () => {
    expect(defaultView(dates, at("2025-09-27"))).toBe("general");
    expect(defaultView(dates, at("2026-02-01"))).toBe("general");
  });

  it("opens on the week whose days ahead reach into the period starting on a Wednesday", () => {
    expect(defaultView(dates, at("2025-09-29"))).toBe("week");
    expect(defaultView(dates, at("2025-09-28"))).toBe("week");
    const toWednesday = { ...dates, lectureEnd: "2025-12-10" };
    expect(defaultView(toWednesday, at("2025-12-10"))).toBe("week");
    expect(defaultView(toWednesday, at("2025-12-11"))).toBe("general");
  });

  it("takes Sunday for the week ahead", () => {
    const fromMonday = { ...dates, lectureStart: "2025-10-06" };
    expect(defaultView(fromMonday, at("2025-10-05"))).toBe("week");
    const toSaturday = { ...dates, lectureEnd: "2025-12-13" };
    expect(defaultView(toSaturday, at("2025-12-13"))).toBe("week");
    expect(defaultView(toSaturday, at("2025-12-14"))).toBe("general");
  });

  it("opens on the general grid without dates or with an inverted period", () => {
    expect(defaultView(null, at("2025-12-10"))).toBe("general");
    const inverted = { ...dates, lectureStart: "2026-02-01" };
    expect(defaultView(inverted, at("2025-12-10"))).toBe("general");
  });
});

describe("shownWeek / shownDay", () => {
  const midnight = (iso: string) => new Date(`${iso}T00:00:00`).getTime();
  const time = (iso: string) => new Date(`${iso}:00`);
  const day = (picked: Picked<Day> | null, now: Date, week = openingWeek(now)) =>
    shownDay(picked, now, week);

  it("show this week and today until the user picks", () => {
    expect(shownWeek(null, at("2025-10-09"))).toBe(midnight("2025-10-06"));
    expect(day(null, at("2025-10-09"))).toBe("thursday");
    expect(day(null, at("2025-10-11"))).toBe("other");
  });

  it("show the next day from 19:00 on", () => {
    expect(day(null, time("2025-10-09T18:59"))).toBe("thursday");
    expect(day(null, time("2025-10-09T19:00"))).toBe("friday");
    expect(day(null, time("2025-10-10T20:00"))).toBe("other");
    expect(day(null, time("2025-10-11T20:00"))).toBe("other");
  });

  it("show the next week and its Monday all Sunday", () => {
    expect(shownWeek(null, at("2025-10-11"))).toBe(midnight("2025-10-06"));
    for (const clock of ["00:00", "12:00", "19:30", "23:59"]) {
      const sunday = time(`2025-10-12T${clock}`);
      expect(shownWeek(null, sunday)).toBe(midnight("2025-10-13"));
      expect(day(null, sunday)).toBe("monday");
    }
  });

  it("keep Sunday's own list in the week ending", () => {
    const sunday = time("2025-10-12T20:00");
    expect(calendarWeek(sunday)).toBe(midnight("2025-10-06"));
    expect(day(null, sunday, calendarWeek(sunday))).toBe("other");
  });

  it("keep a week pick until the week moves on, like a fresh start", () => {
    const week = weekPick(midnight("2025-11-03"), at("2025-10-08"));
    expect(shownWeek(week, time("2025-10-11T23:59"))).toBe(midnight("2025-11-03"));
    expect(shownWeek(week, time("2025-10-12T00:00"))).toBe(midnight("2025-10-13"));
  });

  it("keep the picked week's Monday when the device changes its time zone", () => {
    try {
      vi.stubEnv("TZ", "Europe/Berlin");
      const now = at("2026-10-21");
      const week = weekPick(midnight("2026-10-26"), now);
      vi.stubEnv("TZ", "America/New_York");
      expect(shownWeek(week, now)).toBe(midnight("2026-10-26"));
      vi.stubEnv("TZ", "Asia/Tokyo");
      expect(shownWeek(week, now)).toBe(midnight("2026-10-26"));
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("hold a week pick made on Sunday through the week ahead", () => {
    const week = weekPick(midnight("2025-11-03"), at("2025-10-12"));
    expect(shownWeek(week, time("2025-10-18T23:59"))).toBe(midnight("2025-11-03"));
    expect(shownWeek(week, time("2025-10-19T00:00"))).toBe(midnight("2025-10-20"));
  });

  it("end a look back made on Sunday with that day", () => {
    for (const back of ["2025-10-06", "2025-09-29"]) {
      const week = weekPick(midnight(back), time("2025-10-12T20:00"));
      expect(shownWeek(week, time("2025-10-12T23:59"))).toBe(midnight(back));
      expect(shownWeek(week, time("2025-10-13T00:00"))).toBe(midnight("2025-10-13"));
    }
  });

  it("keep a day pick until the next 19:00", () => {
    const pick = dayPick("monday", null, at("2025-10-09"));
    expect(day(pick, time("2025-10-09T18:59"))).toBe("monday");
    expect(day(pick, time("2025-10-09T19:00"))).toBe("friday");
  });

  it("keep an evening pick until the next evening", () => {
    const pick = dayPick("monday", null, time("2025-10-09T20:00"));
    expect(day(pick, time("2025-10-10T18:59"))).toBe("monday");
    expect(day(pick, time("2025-10-10T19:00"))).toBe("other");
  });

  it("end a Saturday evening pick at midnight, with the week", () => {
    const pick = dayPick("friday", null, time("2025-10-11T20:00"));
    expect(day(pick, time("2025-10-11T23:59"))).toBe("friday");
    expect(day(pick, time("2025-10-12T00:00"))).toBe("monday");
  });

  it("end a day pick made on Sunday at 19:00, one made later the next evening", () => {
    const morning = dayPick("friday", null, time("2025-10-12T10:00"));
    expect(day(morning, time("2025-10-12T18:59"))).toBe("friday");
    expect(day(morning, time("2025-10-12T19:00"))).toBe("monday");
    expect(day(morning, time("2025-10-13T08:00"))).toBe("monday");
    const evening = dayPick("friday", null, time("2025-10-12T20:00"));
    expect(day(evening, time("2025-10-13T18:59"))).toBe("friday");
    expect(day(evening, time("2025-10-13T19:00"))).toBe("tuesday");
  });

  it("hold a day pick in another week as long as the week pick", () => {
    const now = time("2025-10-08T18:30");
    const week = weekPick(midnight("2025-09-29"), now);
    const pick = dayPick("other", week, now);
    expect(day(pick, time("2025-10-08T19:00"), shownWeek(week, now))).toBe("other");
    expect(day(pick, time("2025-10-11T23:59"), shownWeek(week, now))).toBe("other");
    const sunday = time("2025-10-12T00:00");
    expect(shownWeek(week, sunday)).toBe(midnight("2025-10-13"));
    expect(day(pick, sunday)).toBe("monday");
  });

  it("move a day pick on with the clock in the week the app opens on", () => {
    const now = time("2025-10-08T18:30");
    const pick = dayPick("monday", weekPick(midnight("2025-10-06"), now), now);
    expect(day(pick, time("2025-10-08T19:00"))).toBe("thursday");
  });

  it("end a look back's day pick made on Sunday with that day too", () => {
    const now = time("2025-10-12T20:00");
    const week = weekPick(calendarWeek(now), now);
    const pick = dayPick("other", week, now);
    expect(day(pick, time("2025-10-12T23:59"), shownWeek(week, now))).toBe("other");
    expect(day(pick, time("2025-10-13T08:00"))).toBe("monday");
  });
});

describe("phoneDay", () => {
  const midnight = (iso: string) => new Date(`${iso}T00:00:00`).getTime();
  const time = (iso: string) => new Date(`${iso}:00`);

  it("keeps the day of a week the user went to past 19:00, until the week moves on", () => {
    const week = weekPick(midnight("2025-10-13"), time("2025-10-08T18:55"));
    expect(phoneDay(null, week, time("2025-10-08T18:59"))).toBe("wednesday");
    expect(phoneDay(null, week, time("2025-10-08T19:00"))).toBe("wednesday");
    expect(phoneDay(null, week, time("2025-10-11T23:59"))).toBe("wednesday");
    expect(phoneDay(null, week, time("2025-10-12T00:00"))).toBe("monday");
  });

  it("keeps it from one such week to the next, whatever the clock says meanwhile", () => {
    const first = weekPick(midnight("2025-10-13"), time("2025-10-10T18:55"));
    const second = weekPick(midnight("2025-10-20"), time("2025-10-10T19:05"), first);
    expect(phoneDay(null, second, time("2025-10-10T19:06"))).toBe("friday");
  });

  it("goes by the clock again back in the week the app opens on", () => {
    const away = weekPick(midnight("2025-10-13"), time("2025-10-08T18:55"));
    const back = weekPick(midnight("2025-10-06"), time("2025-10-08T18:57"), away);
    expect(phoneDay(null, back, time("2025-10-08T18:58"))).toBe("wednesday");
    expect(phoneDay(null, back, time("2025-10-08T19:00"))).toBe("thursday");
    const again = weekPick(midnight("2025-10-13"), time("2025-10-08T19:05"), back);
    expect(phoneDay(null, again, time("2025-10-08T19:05"))).toBe("thursday");
  });

  it("shows Sunday's own list in the week ending, Monday in the week ahead", () => {
    const now = time("2025-10-12T18:00");
    const ending = weekPick(midnight("2025-10-06"), now);
    expect(phoneDay(null, ending, time("2025-10-12T19:30"))).toBe("other");
    expect(phoneDay(null, weekPick(midnight("2025-10-13"), now, ending), now)).toBe("monday");
  });

  it("heeds a picked day before all that", () => {
    const now = time("2025-10-08T18:55");
    const week = weekPick(midnight("2025-10-13"), now);
    expect(phoneDay(dayPick("friday", week, now), week, time("2025-10-08T19:00"))).toBe("friday");
  });
});

describe("todayIn", () => {
  it("is the weekday, in the running week alone", () => {
    const wednesday = at("2025-10-15");
    expect(todayIn(calendarWeek(wednesday), wednesday)).toBe("wednesday");
    expect(todayIn(calendarWeek(at("2025-10-22")), wednesday)).toBeNull();
  });

  it("is none on a weekend, which has no column", () => {
    expect(todayIn(calendarWeek(at("2025-10-18")), at("2025-10-18"))).toBeNull();
  });
});

describe("isAtToday", () => {
  const now = at("2025-10-15");
  const week = openingWeek(now);

  it("is where the app opens, on a phone the day, too", () => {
    expect(isAtToday(week, null, now)).toBe(true);
    expect(isAtToday(week, "wednesday", now)).toBe(true);
    expect(isAtToday(week, "monday", now)).toBe(false);
    expect(isAtToday(openingWeek(at("2025-10-22")), null, now)).toBe(false);
  });
});

describe("placeInWeek", () => {
  const now = at("2025-10-15");
  const nextWeek = new Date(openingWeek(at("2025-10-22")));
  const nothing = { week: null, day: null };

  it("takes the day picked before along, for as long as the week", () => {
    const before = { week: null, day: dayPick("friday", null, now) };
    const place = placeInWeek(nextWeek, undefined, before, now);
    expect(shownWeek(place.week, now)).toBe(nextWeek.getTime());
    expect(place.day).toEqual({ value: "friday", until: place.week!.until });
  });

  it("goes to the day asked for instead", () => {
    const before = { week: null, day: dayPick("friday", null, now) };
    expect(placeInWeek(nextWeek, "monday", before, now).day?.value).toBe("monday");
  });

  it("picks no day by itself", () => {
    expect(placeInWeek(nextWeek, undefined, nothing, now).day).toBeNull();
  });
});

describe("slidePage", () => {
  const week = (iso: string) => new Date(openingWeek(at(iso)));

  it("counts up by week, by day within one, and ends with the general view", () => {
    const pages = [
      slidePage(week("2025-10-15"), "monday"),
      slidePage(week("2025-10-15"), "other"),
      slidePage(week("2025-10-22"), "monday"),
      slidePage(null, "monday"),
      slidePage(null, "tuesday"),
    ];
    expect(pages).toEqual([...pages].sort((a, b) => a - b));
    expect(new Set(pages).size).toBe(pages.length);
  });

  it("is one page for the whole week", () => {
    expect(slidePage(week("2025-10-15"), null)).toBe(week("2025-10-15").getTime());
  });
});
