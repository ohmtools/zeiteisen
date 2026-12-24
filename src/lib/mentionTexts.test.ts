import { describe, expect, it } from "vitest";
import { m } from "@/i18n";
import { mentionResolver, mentionsOfText, type MentionStatus } from "@/lib/mentions";
import { mentionDates, noticeOf, relinksOf } from "@/lib/mentionTexts";
import { profile, subject, timetable, weekly } from "@/lib/primitives/fixtures.test-util";
import type { Profile } from "@/lib/primitives/profile";
import { dayDateLabel, shortDate } from "@/lib/subjects";

const TODAY = new Date("2026-10-25T00:00:00");
const link = (content: string) => mentionsOfText(`@[${content}]`)[0];
const day = (date: string) => dayDateLabel(date);
const short = (date: string) => shortDate(new Date(`${date}T00:00:00`));

describe("the dates in a chip", () => {
  it("are up to two days, then an ellipsis", () => {
    expect(mentionDates(link("2026-11-05 MA3"))).toBe(day("2026-11-05"));
    expect(mentionDates(link("2026-11-12 2026-11-05 MA3"))).toBe(
      `${short("2026-11-05")}, ${short("2026-11-12")}`,
    );
    expect(mentionDates(link("2026-11-05 2026-11-12 2026-11-19 MA3"))).toBe(
      `${short("2026-11-05")}, ${short("2026-11-12")}, …`,
    );
  });

  it("are a span, or its open ends", () => {
    const from = m.mention_from({ date: day("2026-11-05") });
    expect(mentionDates(link("2026-11-05+ 2026-11-12- MA3"))).toBe(
      `${day("2026-11-05")}–${day("2026-11-12")}`,
    );
    expect(mentionDates(link("2026-11-05+ MA3"))).toBe(from);
    expect(mentionDates(link("2026-11-05+ 2026-10-01- MA3"))).toBe(
      `${m.mention_until({ date: day("2026-10-01") })}, ${from}`,
    );
  });

  it("say the time, where one is given", () => {
    expect(mentionDates(link("2026-11-05+ 08:00 MA3"))).toMatch(/ 08:00$/);
  });
});

describe("a chip that shows no Termin", () => {
  const ma3 = subject("MA3");
  const off = timetable("BEI3", [ma3]);
  off.subjects = off.subjects.with(0, { enabled: false });
  const later = subject("MA3", {
    repeat: weekly("monday", "A", { startTime: { hour: 8, minute: 30 } }),
  });
  const ONE = "2026-10-26 08:00 MA3 SU";

  const statusIn = (content: string, ...profiles: Profile[]) => {
    const { status } = mentionResolver(profiles, "Plan A", null, TODAY);
    return status(link(content)) as Exclude<MentionStatus, { kind: "ok" }>;
  };
  const noticeIn = (content: string, ...profiles: Profile[]) =>
    noticeOf(link(content), statusIn(content, ...profiles));

  it("says that the class is switched off, or whose it is", () => {
    expect(noticeIn(ONE, profile("Plan A", [off]))).toEqual({
      title: m.mention_off_title(),
      text: m.mention_off_text({ label: "MA3 SU" }),
    });
    const elsewhere = profile("Plan B", [timetable("BEI3", [ma3])]);
    expect(noticeIn(ONE, profile("Plan A", []), elsewhere)).toEqual({
      title: m.mention_elsewhere_title(),
      text: m.mention_elsewhere_text({ label: "MA3 SU", profile: "Plan B" }),
    });
  });

  it("says where a moved one went, and that a lost one is gone", () => {
    const date = day("2026-10-26");
    expect(noticeIn(ONE, profile("Plan A", [timetable("BEI3", [later])]))).toEqual({
      title: m.mention_broken_title(),
      text: m.mention_moved_text({ date, label: "MA3 SU", time: "08:30", old: "08:00" }),
    });
    expect(noticeIn(ONE, profile("Plan A", [])).text).toBe(m.mention_broken_text({ date }));
  });

  it("tells a class without fitting dates from one that is gone", () => {
    const past = "2020-01-01 MA3 SU";
    expect(noticeIn(past, profile("Plan A", [timetable("BEI3", [ma3])])).title).toBe(
      m.mention_dates_broken_title(),
    );
    expect(noticeIn("MA3 SU", profile("Plan A", [])).title).toBe(m.mention_class_broken_title());
  });

  it("offers the same class at its new time, each only once", () => {
    const twice = profile("Plan A", [timetable("BEI3", [later]), timetable("BEI4", [later])]);
    const status = statusIn(ONE, twice);
    expect(status.kind === "broken" && relinksOf(link(ONE), status.candidates)).toEqual([
      { text: "@[2026-10-26 08:30 MA3 SU]", detail: "SU 08:30" },
    ]);
  });
});
