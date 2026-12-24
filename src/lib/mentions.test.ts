import { describe, expect, it } from "vitest";
import { dated, profile, subject, timetable, weekly } from "@/lib/primitives/fixtures.test-util";
import type { SemesterDates } from "@/lib/primitives/meta";
import {
  datesByLabel,
  followMentions,
  labelParts,
  lastDay,
  marksBlock,
  mentionLabel,
  mentionMatches,
  mentionResolver,
  mentionsOfText,
  mentionToken,
  notedKeys,
  onePerLine,
  parseMentionQuery,
  partsFor,
  pickedTokens,
  pickerRange,
  pickerRows,
  plainText,
  seriesIn,
  showsMention,
  successorIndex,
  withMentionTask,
} from "@/lib/mentions";
import { groupName } from "@/lib/primitives/group";
import type { Subjects } from "@/lib/primitives/subject";
import { eventsForWeek } from "@/lib/primitives/week";
import { generalEntries, weekEntries, type Entry } from "@/lib/layout";
import type { Timetable } from "@/lib/primitives/timetable";

const DATES: SemesterDates = {
  year: 2026,
  lectureStart: "2026-10-05",
  lectureEnd: "2026-11-06",
  events: [
    {
      title: { de: "Ferien", en: "Break" },
      startDate: "2026-10-19",
      endDate: "2026-10-23",
      noLectures: true,
    },
  ],
};

const MA3 = subject("MA3", { kind: ["Ue"], group: { category: 2, index: 1 } });
const PH2 = subject("PH2", {
  repeat: weekly("wednesday", "A", { startTime: { hour: 14, minute: 0 } }),
});
const EXAM = subject("PH2", { kind: ["SU"], repeat: dated("2027-02-10") });
const TIMETABLES = [timetable("BEI3", [MA3, PH2, EXAM])];
const PROFILES = [profile("Main", TIMETABLES)];
const TODAY = new Date("2026-10-25T00:00:00");

const LINK = "- [ ] Sheet 3 @[2026-10-26 08:00 MA3 Ue 2.1]";

function withSubjects(subjects: Subjects<{ enabled: boolean }>): Timetable {
  return { ...TIMETABLES[0], subjects };
}

describe("labels", () => {
  it("spell name, kinds and group, and read back from the end", () => {
    expect(mentionLabel(MA3)).toBe("MA3 Ue 2.1");
    expect(labelParts("Mathe 3 SU,Ue 2.1")).toEqual({
      name: "Mathe 3",
      kinds: ["SU", "Ue"],
      group: "2.1",
    });
    expect(labelParts("PH2 SU")).toEqual({ name: "PH2", kinds: ["SU"], group: null });
    expect(labelParts("PH2")).toEqual({ name: "PH2", kinds: null, group: null });
    expect(labelParts("MA3 2.1")).toEqual({ name: "MA3", kinds: null, group: "2.1" });
    expect(labelParts("2.1")).toEqual({ name: "2.1", kinds: null, group: null });
  });

  it("read kinds in any case", () => {
    expect(labelParts("ph2 su,UE")).toEqual({ name: "ph2", kinds: ["SU", "Ue"], group: null });
  });

  it("have a one-word name without kinds, so words in brackets stay text", () => {
    expect(labelParts("PH2 Lecture")).toBeNull();
  });

  it("keep brackets and line ends out of a name", () => {
    expect(mentionLabel(subject("A]b"))).toBe("A b SU");
    expect(mentionLabel(subject("A@[b"))).toBe("A b SU");
  });

  it("keep a time or date in a name apart from the link's", () => {
    for (const name of ["Exam 10:00", "9:45", "Exam 2027-02-05", "2026-12-24+ x", "A@[b"]) {
      const timetables = [timetable("BEI3", [subject(name)])];
      const series = seriesIn(timetables, DATES, pickerRange(timetables, DATES, TODAY));
      const resolver = mentionResolver([profile("Main", timetables)], "Main", DATES, TODAY);
      const all = series[0].dates;
      for (const picked of [all.slice(0, 1), all.slice(0, 2), all]) {
        const [mention] = mentionsOfText(pickedTokens(picked, series)[0]);
        expect(all.filter((entry) => mentionMatches(mention, entry))).toEqual(picked);
        expect(resolver.status(mention).kind).toBe("ok");
      }
    }
  });
});

describe("mentionResolver", () => {
  it("finds the block of a link written for it", () => {
    const [mention] = mentionsOfText(LINK);
    const status = mentionResolver(PROFILES, "Main", DATES, TODAY).status(mention);
    expect(status.kind).toBe("ok");
    if (status.kind !== "ok") return;
    expect(mentionToken(status.entry)).toBe(mention.text);
  });

  it("tells a switched-off class and one in another profile from a gone one", () => {
    const [mention] = mentionsOfText(LINK);
    const off = withSubjects(
      TIMETABLES[0].subjects.withMappedExtra((_, i) => ({ enabled: i !== 0 })),
    );
    expect(
      mentionResolver([profile("Main", [off])], "Main", DATES, TODAY).status(mention).kind,
    ).toBe("off");
    const elsewhere = mentionResolver([profile("Empty", []), ...PROFILES], "Empty", DATES, TODAY);
    expect(elsewhere.status(mention)).toMatchObject({ kind: "elsewhere", profile: "Main" });
  });

  it("offers the class at its new time for a link that no longer fits", () => {
    const [mention] = mentionsOfText("@[2026-10-26 09:45 MA3 Ue 2.1]");
    const status = mentionResolver(PROFILES, "Main", DATES, TODAY).status(mention);
    expect(status.kind).toBe("broken");
    if (status.kind !== "broken") return;
    expect(status.candidates.map((one) => one.text)).toEqual(["@[2026-10-26 08:00 MA3 Ue 2.1]"]);
  });

  it("finds nothing on a day off", () => {
    const [mention] = mentionsOfText("@[2026-10-19 08:00 MA3 Ue 2.1]");
    expect(mentionResolver(PROFILES, "Main", DATES, TODAY).status(mention)).toEqual({
      kind: "broken",
      candidates: [],
      classLeft: true,
    });
  });

  it("words a line without the link it is shown for", () => {
    const [mention] = mentionsOfText("Exam in @[2026-10-28 14:00 PH2 SU], open book.");
    expect(plainText(mention.line.pieces)).toBe("Exam in PH2 SU, open book.");
    expect(plainText(mention.line.pieces, mention.start)).toBe("Exam in, open book.");
  });

  it("keeps each link's line and heading", () => {
    const [a, b] = mentionsOfText(
      "@[2026-10-26 08:00 A SU]\n# Exams\n- [ ] @[2026-10-28 08:00 B SU]",
    );
    expect(a.heading).toBe("");
    expect(b.heading).toBe("Exams");
    expect(b.line.task?.done).toBe(false);
    expect(mentionsOfText("# A\n# B @[MA3 Ue]\n@[MA3 Ue]").map((one) => one.heading)).toEqual([
      "",
      "B MA3 Ue",
    ]);
  });
});

it("a line that links to a class twice is listed once, by its first link", () => {
  const links = mentionsOfText("@[MA3 Ue 2.1], also @[MA3] @[MA3]\n@[MA3]\n@[MA3]");
  const lines = onePerLine(links);
  expect(lines.map((one) => one.line.start)).toEqual([0, 34, 41]);
  expect(lines[0]).toBe(links[0]);
});

describe("links to every Termin of a class", () => {
  const EVERY = "Read up @[MA3 Ue 2.1] first";

  it("read as a link without date and time, only for a class's label", () => {
    const [mention] = mentionsOfText(EVERY);
    expect(mention).toMatchObject({
      days: [],
      from: null,
      until: null,
      time: null,
      label: "MA3 Ue 2.1",
    });
    expect(mentionsOfText("see @[the slides] and @[]")).toEqual([]);
  });

  it("stand for the class's next Termin, today's included, after the last one for the last", () => {
    const [mention] = mentionsOfText(EVERY);
    const status = mentionResolver(PROFILES, "Main", DATES, TODAY).status(mention);
    expect(status.kind).toBe("ok");
    if (status.kind !== "ok") return;
    expect(status.entry.meeting.date).toBe("2026-10-26");
    const later = mentionResolver(PROFILES, "Main", DATES, new Date(2026, 9, 27)).status(mention);
    expect(later).toMatchObject({ kind: "ok", entry: { meeting: { date: "2026-11-02" } } });
    const after = mentionResolver(PROFILES, "Main", DATES, new Date(2027, 0, 1)).status(mention);
    expect(after).toMatchObject({ kind: "ok", entry: { meeting: { date: "2026-11-02" } } });
  });

  it("offer the classes of that name when theirs is gone", () => {
    const [mention] = mentionsOfText("@[MA3 SU]");
    const status = mentionResolver(PROFILES, "Main", DATES, TODAY).status(mention);
    expect(status.kind).toBe("broken");
    if (status.kind !== "broken") return;
    expect(status.candidates.map((one) => one.text)).toEqual(["@[MA3 Ue 2.1]"]);
    expect(status.classLeft).toBe(false);
  });

  it("tell a class without a date from a gone one", () => {
    const undated = [
      profile("Main", [timetable("BEI3", [subject("X", { repeat: weekly("other") })])]),
    ];
    const [mention] = mentionsOfText("@[X SU]");
    expect(mentionResolver(undated, "Main", DATES, TODAY).status(mention)).toEqual({
      kind: "broken",
      candidates: [],
      classLeft: true,
    });
  });

  it("follow their class, whatever its time, and count it lost when gone", () => {
    const moved = [
      profile("Main", [
        withSubjects(
          TIMETABLES[0].subjects.withMappedSubjects((one, i) =>
            i === 0 ? { ...one, repeat: weekly("tuesday") } : one,
          ),
        ),
      ]),
    ];
    expect(followMentions(EVERY, PROFILES, moved, DATES, "Main")).toEqual({
      text: EVERY,
      moved: 0,
      lost: 0,
    });
    const regrouped = [
      profile("Main", [
        withSubjects(
          TIMETABLES[0].subjects.withMappedSubjects((one, i) =>
            i === 0 ? { ...one, group: { category: 2, index: 2 } } : one,
          ),
        ),
      ]),
    ];
    expect(followMentions(EVERY, PROFILES, regrouped, DATES, "Main")).toEqual({
      text: "Read up @[MA3 Ue 2.2] first",
      moved: 1,
      lost: 0,
    });
    const removed = [profile("Main", [withSubjects(TIMETABLES[0].subjects.withRemoved(0))])];
    expect(followMentions(EVERY, PROFILES, removed, DATES, null)).toMatchObject({ lost: 1 });
  });
});

describe("links to several days of a class", () => {
  const DAYS = "@[2026-10-12 2026-10-26 08:00 MA3 Ue 2.1]";
  const edited = (patch: Partial<typeof MA3>) => [
    profile("Main", [
      withSubjects(
        TIMETABLES[0].subjects.withMappedSubjects((one, i) =>
          i === 0 ? { ...one, ...patch } : one,
        ),
      ),
    ]),
  ];
  const LATER = weekly("monday", "A", { startTime: { hour: 9, minute: 45 } });
  const status = (profiles: typeof PROFILES, text = DAYS) =>
    mentionResolver(profiles, "Main", DATES, TODAY).status(mentionsOfText(text)[0]);

  it("find their days however far off, without semester dates too", () => {
    const [mention] = mentionsOfText("@[2026-10-12 2026-10-19 MA3 Ue 2.1]");
    const resolver = mentionResolver(PROFILES, "Main", null, new Date(2027, 5, 1));
    expect(resolver.status(mention)).toMatchObject({
      kind: "ok",
      entry: { meeting: { date: "2026-10-19" } },
    });
  });

  it("offer the same days at the class's new time, nothing where it does not meet", () => {
    expect(status(edited({ repeat: LATER }))).toMatchObject({
      kind: "broken",
      candidates: [{ text: "@[2026-10-12 2026-10-26 09:45 MA3 Ue 2.1]", time: "09:45" }],
      classLeft: true,
    });
    expect(status(edited({ repeat: weekly("tuesday") }))).toEqual({
      kind: "broken",
      candidates: [],
      classLeft: true,
    });
    expect(status(PROFILES, "@[2026-10-12 2026-10-26 08:00 MA3 Pr]")).toMatchObject({
      candidates: [{ text: DAYS, time: "08:00" }],
      classLeft: false,
    });
  });

  it("offer them without a time when the class has several", () => {
    const second = {
      ...MA3,
      repeat: weekly("monday", "A", { startTime: { hour: 14, minute: 0 } }),
    };
    const both = [profile("Main", [timetable("BEI3", [{ ...MA3, repeat: LATER }, second])])];
    const now = status(both, "@[2026-10-12 2026-10-26 08:00 MA3 Ue]");
    expect(now).toMatchObject({ candidates: [{ text: "@[2026-10-12 2026-10-26 MA3 Ue 2.1]" }] });
  });

  it("are lost once none of their days fits, followed or not", () => {
    const follow = (after: typeof PROFILES) => followMentions(DAYS, PROFILES, after, DATES, "Main");
    expect(follow(edited({ repeat: weekly("tuesday") }))).toEqual({
      text: DAYS,
      moved: 0,
      lost: 1,
    });
    expect(follow(edited({ repeat: LATER }))).toEqual({ text: DAYS, moved: 0, lost: 1 });
    expect(follow(edited({ name: "MA4" }))).toEqual({
      text: "@[2026-10-12 2026-10-26 08:00 MA4 Ue 2.1]",
      moved: 1,
      lost: 0,
    });
    expect(follow(edited({ name: "MA4", repeat: LATER }))).toEqual({
      text: "@[2026-10-12 2026-10-26 08:00 MA4 Ue 2.1]",
      moved: 1,
      lost: 1,
    });
    const once = edited({ repeat: dated("2026-10-26") });
    expect(follow(once)).toMatchObject({ lost: 0 });
    const gone = edited({ repeat: weekly("tuesday") });
    expect(followMentions(DAYS, gone, edited({ name: "MA4" }), DATES, null).lost).toBe(0);
  });
});

describe("hand-typed links to part of a label", () => {
  const MA3_SU = subject("MA3", { kind: ["SU"] });
  const MA3_UE_2 = subject("MA3", {
    kind: ["Ue"],
    group: { category: 2, index: 2 },
    repeat: weekly("tuesday"),
  });
  const MA3_PR = subject("MA3", {
    kind: ["Pr"],
    group: { category: 2, index: 1 },
    repeat: weekly("thursday"),
  });
  const MA3_SU_UE = subject("MA3", { kind: ["SU", "Ue"], repeat: weekly("friday") });
  const ALL = [MA3, MA3_SU, MA3_UE_2, MA3_PR, MA3_SU_UE, PH2];
  const ON = [profile("Main", [timetable("BEI3", ALL)])];
  const named = (text: string) => {
    const [mention] = mentionsOfText(text);
    return ALL.filter((one) =>
      mentionMatches(mention, { subject: one, meeting: { date: null } } as never),
    ).map(mentionLabel);
  };

  it("point at every class whose label has the parts given", () => {
    expect(named("@[MA3]")).toEqual([
      "MA3 Ue 2.1",
      "MA3 SU",
      "MA3 Ue 2.2",
      "MA3 Pr 2.1",
      "MA3 SU,Ue",
    ]);
    expect(named("@[MA3 2.1]")).toEqual(["MA3 Ue 2.1", "MA3 Pr 2.1"]);
    expect(named("@[MA3 Ue 2.1]")).toEqual(["MA3 Ue 2.1"]);
  });

  it("take every class holding the kinds named, among others too", () => {
    expect(named("@[MA3 Ue]")).toEqual(["MA3 Ue 2.1", "MA3 Ue 2.2", "MA3 SU,Ue"]);
    expect(named("@[MA3 SU]")).toEqual(["MA3 SU", "MA3 SU,Ue"]);
    expect(named("@[MA3 Ue,SU]")).toEqual(["MA3 SU,Ue"]);
  });

  it("read name and kinds in any case", () => {
    expect(named("@[ma3 ue]")).toEqual(named("@[MA3 Ue]"));
    expect(named("@[Ma3 2.1]")).toEqual(named("@[MA3 2.1]"));
    const [one] = mentionsOfText("@[2026-10-26 08:00 ma3 ue 2.1]");
    expect(mentionResolver(PROFILES, "Main", DATES, TODAY).status(one).kind).toBe("ok");
  });

  it("stand for the next Termin of any of them, Thursday's lab before Monday's exercise", () => {
    const [mention] = mentionsOfText("@[MA3 2.1]");
    expect(mentionResolver(ON, "Main", DATES, new Date(2026, 9, 27)).status(mention)).toMatchObject(
      { kind: "ok", entry: { meeting: { date: "2026-10-29" } } },
    );
  });

  const RENAMED = [
    profile("Main", [
      timetable(
        "BEI3",
        ALL.map((one) => (one === MA3_PR ? { ...one, name: "MA4" } : one)),
      ),
    ]),
  ];

  it("keep their shape when following a renamed class", () => {
    expect(followMentions("@[MA3 Pr]", ON, RENAMED, DATES, "Main").text).toBe("@[MA4 Pr]");
  });

  it("follow nothing while another class still fits", () => {
    expect(followMentions("@[MA3]", ON, RENAMED, DATES, "Main")).toMatchObject({
      moved: 0,
      lost: 0,
    });
  });
});

describe("hand-typed links in any order", () => {
  const fields = (text: string) => {
    const [mention] = mentionsOfText(text);
    return (
      mention && {
        days: mention.days,
        from: mention.from,
        time: mention.time,
        parts: labelParts(mention.label),
      }
    );
  };

  it("read their parts wherever they stand", () => {
    const usual = fields("@[2026-10-26 08:00 MA3 Ue 2.1]");
    expect(fields("@[2.1 Ue 08:00 MA3 2026-10-26]")).toEqual(usual);
    expect(fields("@[ue ma3 8:00 2.1 2026-10-26]")).toMatchObject({
      days: ["2026-10-26"],
      time: "08:00",
      parts: { name: "ma3", kinds: ["Ue"], group: "2.1" },
    });
    expect(fields("@[Ue MA3 2026-11-05+]")).toMatchObject({
      days: [],
      from: "2026-11-05",
      parts: { name: "MA3", kinds: ["Ue"], group: null },
    });
    expect(fields("@[2.1 MA3]")).toMatchObject({
      parts: { name: "MA3", kinds: null, group: "2.1" },
    });
  });

  it("add up kinds given in several words", () => {
    expect(labelParts("SU MA3 Ue")).toEqual({ name: "MA3", kinds: ["SU", "Ue"], group: null });
  });

  it("match as the usual order does", () => {
    const [one] = mentionsOfText("@[2.1 ue 2026-10-26 08:00 MA3]");
    expect(mentionResolver(PROFILES, "Main", DATES, TODAY).status(one).kind).toBe("ok");
  });

  it("keep a name of kind codes read from the end", () => {
    expect(labelParts("S SU")).toEqual({ name: "S", kinds: ["SU"], group: null });
  });

  it("keep the class of links the picker wrote for a name with words shaped like kinds or a group", () => {
    const robotics = subject("WF Robotik 1.1", { kind: ["WF"], group: { category: 2, index: 1 } });
    const elective = subject("WF Robotik", { kind: ["WF"] });
    const profiles = [profile("Main", [timetable("BEI3", [robotics, elective])])];
    const resolver = mentionResolver(profiles, "Main", DATES, TODAY);
    const [one, every, other] = mentionsOfText(
      `@[2026-10-26 08:00 WF Robotik 1.1 WF 2.1] @[${mentionLabel(robotics)}] @[${mentionLabel(elective)}]`,
    );
    expect(resolver.status(one)).toMatchObject({ kind: "ok", entry: { subject: robotics } });
    expect(resolver.status(every)).toMatchObject({ kind: "ok", entry: { subject: robotics } });
    expect(resolver.status(other)).toMatchObject({ kind: "ok", entry: { subject: elective } });
    expect(partsFor(every.label, robotics)).toEqual({
      name: "WF Robotik 1.1",
      kinds: ["WF"],
      group: "2.1",
    });
    const regrouped = [
      profile("Main", [
        timetable("BEI3", [{ ...robotics, group: { category: 2, index: 2 } }, elective]),
      ]),
    ];
    expect(followMentions(every.text, profiles, regrouped, DATES, "Main").text).toBe(
      "@[WF Robotik 1.1 WF 2.2]",
    );
  });
});

describe("hand-typed links from or up to a date", () => {
  const dates = (text: string, today = TODAY) => {
    const [mention] = mentionsOfText(text);
    const series = seriesIn(TIMETABLES, DATES, pickerRange(TIMETABLES, DATES, today));
    return series
      .flatMap((one) => one.dates)
      .filter((entry) => mentionMatches(mention, entry))
      .map((entry) => entry.meeting.date!)
      .sort((a, b) => a.localeCompare(b));
  };

  it("read the sign after the date, the time optional", () => {
    expect(mentionsOfText("@[2026-11-02+ MA3]")[0]).toMatchObject({
      days: [],
      from: "2026-11-02",
      until: null,
      time: null,
      label: "MA3",
    });
    expect(mentionsOfText("@[2026-11-02- 08:00 MA3 Ue]")[0]).toMatchObject({
      time: "08:00",
      until: "2026-11-02",
    });
  });

  it("are no link with two dates of one sign or a time without a date", () => {
    expect(mentionsOfText("@[2026-11-02+ 2026-11-09+ MA3]")).toEqual([]);
    expect(mentionsOfText("@[08:00 MA3]")).toEqual([]);
  });

  it("take every Termin on the days named, at the time if given", () => {
    expect(dates("@[2026-10-12 2026-11-02 MA3]")).toEqual(["2026-10-12", "2026-11-02"]);
    expect(dates("@[2026-10-12 2026-11-02 09:00 MA3]")).toEqual([]);
  });

  it("name nothing on a day without the class", () => {
    expect(dates("@[2026-10-13 2026-10-26 MA3]")).toEqual(["2026-10-26"]);
  });

  it("take what lies between a from and an up to, or both ends when crossed", () => {
    expect(dates("@[2026-10-12+ 2026-10-26- MA3]")).toEqual(["2026-10-12", "2026-10-26"]);
    expect(dates("@[2026-10-26+ 2026-10-12- MA3]")).toEqual([
      "2026-10-05",
      "2026-10-12",
      "2026-10-26",
      "2026-11-02",
    ]);
    expect(dates("@[2026-11-02+ 2026-10-05- MA3]")).toEqual(["2026-10-05", "2026-11-02"]);
  });

  it("add the days named alone to the span", () => {
    expect(dates("@[2026-10-05 2026-10-26+ MA3]")).toEqual([
      "2026-10-05",
      "2026-10-26",
      "2026-11-02",
    ]);
  });

  it("are past once the last day they can name is", () => {
    const last = (text: string) => lastDay(mentionsOfText(text)[0]);
    expect(last("@[2026-10-12 2026-11-02 MA3]")).toBe("2026-11-02");
    expect(last("@[2026-10-12+ 2026-10-26- MA3]")).toBe("2026-10-26");
    expect(last("@[2026-10-12+ MA3]")).toBeNull();
    expect(last("@[2026-10-26+ 2026-10-12- MA3]")).toBeNull();
    expect(last("@[MA3]")).toBeNull();
  });

  it("take the date's Termin and every one after / before it", () => {
    expect(dates("@[MA3]")).toEqual(["2026-10-05", "2026-10-12", "2026-10-26", "2026-11-02"]);
    expect(dates("@[2026-10-26+ MA3]")).toEqual(["2026-10-26", "2026-11-02"]);
    expect(dates("@[2026-10-26- MA3]")).toEqual(["2026-10-05", "2026-10-12", "2026-10-26"]);
    expect(dates("@[2026-10-26+ 08:01 MA3]")).toEqual(["2026-11-02"]);
    expect(dates("@[2026-10-26- 07:59 MA3]")).toEqual(["2026-10-05", "2026-10-12"]);
  });

  it("stand for the next Termin in their span, for the last one of a span gone by", () => {
    const resolve = (text: string, today: Date) =>
      mentionResolver(PROFILES, "Main", DATES, today).status(mentionsOfText(text)[0]);
    expect(resolve("@[2026-11-02+ MA3]", TODAY)).toMatchObject({
      kind: "ok",
      entry: { meeting: { date: "2026-11-02" } },
    });
    expect(resolve("@[2026-10-12- MA3]", TODAY)).toMatchObject({
      kind: "ok",
      entry: { meeting: { date: "2026-10-12" } },
    });
    expect(resolve("@[2026-11-03+ MA3]", TODAY).kind).toBe("broken");
  });

  it("keep date and sign when following their class", () => {
    const renamed = [
      profile("Main", [
        withSubjects(
          TIMETABLES[0].subjects.withMappedSubjects((one, i) =>
            i === 0 ? { ...one, name: "MA4" } : one,
          ),
        ),
      ]),
    ];
    expect(
      followMentions("@[2026-10-26+ 08:00 MA3 Ue]", PROFILES, renamed, DATES, "Main").text,
    ).toBe("@[2026-10-26+ 08:00 MA4 Ue]");
  });
});

describe("followMentions", () => {
  const edited = (patch: Partial<typeof MA3>) =>
    profile("Main", [
      withSubjects(
        TIMETABLES[0].subjects.withMappedSubjects((one, i) =>
          i === 0 ? { ...one, ...patch } : one,
        ),
      ),
    ]);

  it("moves a link along with an edit of its class", () => {
    const after = [
      edited({ repeat: weekly("monday", "A", { startTime: { hour: 9, minute: 45 } }) }),
    ];
    expect(followMentions(LINK, PROFILES, after, DATES, "Main")).toEqual({
      text: "- [ ] Sheet 3 @[2026-10-26 09:45 MA3 Ue 2.1]",
      moved: 1,
      lost: 0,
    });
  });

  it("puts each of several links in its own place, whatever their new length", () => {
    const after = [edited({ name: "Mathematics 3" })];
    const text = "@[MA3] then @[2026-10-26 08:00 MA3 Ue 2.1] and @[MA3 Ue]";
    expect(followMentions(text, PROFILES, after, DATES, "Main")).toEqual({
      text: "@[Mathematics 3 Ue 2.1] then @[2026-10-26 08:00 Mathematics 3 Ue 2.1] and @[Mathematics 3 Ue]",
      moved: 3,
      lost: 0,
    });
  });

  it("follows the edited profile's class even where another profile keeps it", () => {
    const after = [
      edited({ repeat: weekly("monday", "A", { startTime: { hour: 9, minute: 45 } }) }),
      profile("Other", TIMETABLES),
    ];
    expect(
      followMentions(LINK, [...PROFILES, profile("Other", TIMETABLES)], after, DATES, "Main"),
    ).toMatchObject({ moved: 1, lost: 0 });
  });

  it("counts a link lost when its date is gone, or without following", () => {
    const tuesday = [edited({ repeat: weekly("tuesday") })];
    expect(followMentions(LINK, PROFILES, tuesday, DATES, "Main")).toMatchObject({
      moved: 0,
      lost: 1,
    });
    const renamed = [edited({ name: "MA4" })];
    expect(followMentions(LINK, PROFILES, renamed, DATES, null)).toMatchObject({
      moved: 0,
      lost: 1,
    });
    const removed = [profile("Main", [withSubjects(TIMETABLES[0].subjects.withRemoved(0))])];
    expect(followMentions(LINK, PROFILES, removed, DATES, null)).toMatchObject({ lost: 1 });
  });

  it("leaves links alone on switching off and renaming a timetable", () => {
    const off = [
      profile("Main", [
        withSubjects(TIMETABLES[0].subjects.withMappedExtra(() => ({ enabled: false }))),
      ]),
    ];
    expect(followMentions(LINK, PROFILES, off, DATES, "Main")).toEqual({
      text: LINK,
      moved: 0,
      lost: 0,
    });
    const renamed = [profile("Main", [{ ...TIMETABLES[0], name: "Other" }])];
    expect(followMentions(LINK, PROFILES, renamed, DATES, "Main")).toEqual({
      text: LINK,
      moved: 0,
      lost: 0,
    });
  });

  it("follows only the one subject that changed", () => {
    const a = subject("A");
    const b = subject("B");
    expect(successorIndex([a, b], [a, { ...b, name: "C" }], 1)).toBe(1);
    expect(successorIndex([a, b], [b, { ...a, name: "C" }], 0)).toBe(1);
    expect(
      successorIndex(
        [a, b],
        [
          { ...a, name: "X" },
          { ...b, name: "Y" },
        ],
        0,
      ),
    ).toBeNull();
    expect(successorIndex([a, b], [b], 0)).toBeNull();
  });
});

describe("the picker", () => {
  const series = seriesIn(TIMETABLES, DATES, pickerRange(TIMETABLES, DATES, TODAY));
  const haystack = (entry: { subject: { name: string; kind: string[] } }) =>
    `${entry.subject.name} ${entry.subject.kind.join(" ")}`;

  it("has a row per class and time, by weekday then time, the exam too", () => {
    expect(series.map((one) => `${one.entry.subject.name} ${one.dates.length}`)).toEqual([
      "MA3 4",
      "PH2 1",
      "PH2 4",
    ]);
  });

  it("reaches to every date but a year typed with two digits", () => {
    const typo = timetable("AWPF", [subject("DS", { repeat: dated("0026-02-13", "2026-12-24") })]);
    expect(pickerRange([typo], DATES, TODAY)).toEqual({
      start: new Date(2026, 9, 5),
      end: new Date(2026, 11, 24),
    });
  });

  it("links a row to the next date", () => {
    const rows = pickerRows(series, parseMentionQuery("ma3", TODAY), haystack, TODAY);
    expect(rows.map((row) => [row.entry.meeting.date, row.exact])).toEqual([["2026-10-26", false]]);
  });

  it("narrows to a typed date, weekday (the exam's too) or week", () => {
    const onDate = pickerRows(series, parseMentionQuery("ph2 4.11", TODAY), haystack, TODAY);
    expect(onDate.map((row) => [row.entry.meeting.date, row.exact])).toEqual([
      ["2026-11-04", true],
    ]);
    const wed = pickerRows(series, parseMentionQuery("mi", TODAY), haystack, TODAY);
    expect(wed.map((row) => row.entry.meeting.day)).toEqual(["wednesday", "wednesday"]);
    const week = pickerRows(series, parseMentionQuery("kw45", TODAY), haystack, TODAY);
    expect(week.map((row) => row.entry.meeting.date)).toEqual(["2026-11-02", "2026-11-04"]);
  });

  it("gathers each class's dates by its label, a lecture and its exam as one", () => {
    const byLabel = datesByLabel(series);
    expect([...byLabel].map(([label, dates]) => [label, dates.length])).toEqual([
      ["MA3 Ue 2.1", 4],
      ["PH2 SU", 5],
    ]);
  });

  it("writes a link per class for the Termine picked", () => {
    const byLabel = datesByLabel(series);
    const ma3 = byLabel.get("MA3 Ue 2.1")!;
    expect(pickedTokens([ma3[2]], series)).toEqual(["@[2026-10-26 08:00 MA3 Ue 2.1]"]);
    expect(pickedTokens([ma3[2], ma3[1]], series)).toEqual([
      "@[2026-10-12 2026-10-26 08:00 MA3 Ue 2.1]",
    ]);
    expect(pickedTokens(ma3, series)).toEqual(["@[MA3 Ue 2.1]"]);
  });

  it("leaves the time out of a link when the Termine picked start at different ones", () => {
    const byLabel = datesByLabel(series);
    const ma3 = byLabel.get("MA3 Ue 2.1")!;
    const ph2 = byLabel.get("PH2 SU")!;
    const exam = ph2.find((entry) => entry.meeting.date === "2027-02-10")!;
    expect(pickedTokens([exam, ph2[0], ma3[0]], series)).toEqual([
      "@[2026-10-05 08:00 MA3 Ue 2.1]",
      "@[2026-10-07 2027-02-10 PH2 SU]",
    ]);
  });

  it("names exactly the Termine picked", () => {
    const ma3 = datesByLabel(series).get("MA3 Ue 2.1")!;
    const [token] = pickedTokens([ma3[0], ma3[3]], series);
    const [mention] = mentionsOfText(token);
    const named = series
      .flatMap((one) => one.dates)
      .filter((entry) => mentionMatches(mention, entry));
    expect(named).toEqual([ma3[0], ma3[3]]);
  });

  it("splits a link by start time where the days alone would name a Termin not picked", () => {
    const lecture = (hour: number) =>
      subject("MA3", { repeat: weekly("monday", "A", { startTime: { hour, minute: 0 } }) });
    const double = seriesIn([timetable("T", [lecture(8), lecture(10)])], DATES, {
      start: new Date("2026-10-05T00:00:00"),
      end: new Date("2026-10-16T00:00:00"),
    });
    const [early, late, nextEarly] = datesByLabel(double).get("MA3 SU")!;
    const tokens = pickedTokens([early, late, nextEarly], double);
    expect(tokens).toEqual(["@[2026-10-05 2026-10-12 08:00 MA3 SU]", "@[2026-10-05 10:00 MA3 SU]"]);
    const links = mentionsOfText(tokens.join(" "));
    const named = double
      .flatMap((one) => one.dates)
      .filter((entry) => links.some((link) => mentionMatches(link, entry)));
    expect(named).toHaveLength(3);
    expect(pickedTokens([early, late], double)).toEqual(["@[2026-10-05 MA3 SU]"]);
  });

  it("reads dates without a year as the nearest one", () => {
    expect(parseMentionQuery("9.11", TODAY).date).toBe("2026-11-09");
    expect(parseMentionQuery("10.2.", TODAY).date).toBe("2027-02-10");
    expect(parseMentionQuery("morgen x", TODAY)).toEqual({
      words: ["x"],
      date: "2026-10-26",
      weekday: null,
      week: null,
      group: null,
    });
  });

  it("reads a day that does not exist as a word", () => {
    expect(parseMentionQuery("31.2", TODAY)).toMatchObject({ words: ["31.2"], date: null });
    expect(parseMentionQuery("13.13", TODAY)).toMatchObject({ words: ["13.13"], date: null });
    expect(parseMentionQuery("29.2.2027", TODAY)).toMatchObject({ date: null });
  });

  it("reads 29.2 as a word when none of last, this and next year has it", () => {
    expect(parseMentionQuery("29.2", TODAY)).toMatchObject({ words: ["29.2"], date: null });
  });

  const grouped = (entry: Entry) =>
    `${haystack(entry)} ${entry.subject.group ? groupName(entry.subject.group) : ""}`;

  it("reads a date typed like a group as the group of a class of it", () => {
    const query = parseMentionQuery("ma3 2.1", TODAY);
    expect(query.group).toBe("2.1");
    const rows = pickerRows(series, query, grouped, TODAY);
    expect(rows.map((row) => [row.entry.meeting.date, row.exact])).toEqual([["2026-10-26", false]]);
  });

  it("reads a date with its last dot or a year as a day only", () => {
    expect(parseMentionQuery("2.1.2027", TODAY).group).toBeNull();
    expect(parseMentionQuery("2.1.", TODAY).group).toBeNull();
    expect(pickerRows(series, parseMentionQuery("ma3 2.1.", TODAY), grouped, TODAY)).toEqual([]);
  });
});

describe("the blocks a link names", () => {
  const monday = new Date("2026-10-26T00:00:00");
  const inWeek = weekEntries(TIMETABLES, monday, eventsForWeek(DATES, monday));
  const inGeneral = generalEntries(TIMETABLES);
  const linksIn = (text: string) => mentionsOfText(text);
  const marked = (text: string, entries: readonly Entry[], general: boolean) =>
    entries
      .filter((entry) => notedKeys(linksIn(text), entries, general).has(entry.key))
      .map((entry) => mentionLabel(entry.subject));

  it("are marked in the week by date, class or span", () => {
    expect(marked("@[2026-10-26 08:00 MA3 Ue 2.1]", inWeek, false)).toEqual(["MA3 Ue 2.1"]);
    expect(marked("@[2026-11-02 08:00 MA3 Ue 2.1]", inWeek, false)).toEqual([]);
    expect(marked("@[MA3 Ue 2.1]", inWeek, false)).toEqual(["MA3 Ue 2.1"]);
    expect(marked("@[2026-10-28+ PH2]", inWeek, false)).toEqual(["PH2 SU"]);
    expect(marked("@[2026-10-29+ PH2]", inWeek, false)).toEqual([]);
  });

  it("are marked in the general view, which has no dates, by class only", () => {
    expect(marked("@[MA3 Ue 2.1]", inGeneral, true)).toEqual(["MA3 Ue 2.1"]);
    expect(marked("@[2026-10-26 08:00 MA3 Ue 2.1]", inGeneral, true)).toEqual([]);
    expect(marksBlock(linksIn("@[2026-10-01+ MA3]")[0], inGeneral[0], true)).toBe(false);
  });

  it("are on screen in their own week only", () => {
    const [link] = linksIn("@[2026-10-26 08:00 MA3 Ue 2.1]");
    const later = new Date("2026-11-02T00:00:00");
    const inLaterWeek = weekEntries(TIMETABLES, later, eventsForWeek(DATES, later));
    expect(showsMention(link, inWeek[0], inWeek, false)).toBe(true);
    expect(showsMention(link, inWeek[0], inLaterWeek, false)).toBe(false);
    expect(showsMention(link, inWeek[0], inGeneral, true)).toBe(false);
    expect(showsMention(linksIn("@[MA3]")[0], inWeek[0], inGeneral, true)).toBe(true);
  });

  it("become a task of their own at the end of the notes", () => {
    const task = "- [ ] @[2026-10-26 08:00 MA3 Ue 2.1] ";
    expect(withMentionTask("Sheet 3", inWeek[0])).toEqual({
      text: `Sheet 3\n${task}`,
      caret: `Sheet 3\n${task}`.length,
    });
    expect(withMentionTask("", inWeek[0]).text).toBe(task);
  });
});
