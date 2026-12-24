import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { m } from "@/i18n";
import { downloadText } from "@/lib/download";
import {
  downloadCalendar,
  downloadProfile,
  profileFileText,
  shareLinkOf,
  timetablesToSend,
} from "@/lib/export";
import { toast } from "@/lib/ohmtools/toast";
import {
  dated,
  fakeCatalog,
  profile,
  subject,
  timetable,
  weekly,
} from "@/lib/primitives/fixtures.test-util";
import type { SemesterDates } from "@/lib/primitives/meta";
import { lectureRange } from "@/lib/primitives/occurrence";
import { getSharedTimetables, parseProfileFile } from "@/lib/primitives/profile";
import { encodeShare, shareUrl } from "@/lib/share";
import { subjectLabel } from "@/lib/subjects";

vi.mock("@/lib/download", async (original) => ({
  ...(await original<typeof import("@/lib/download")>()),
  downloadText: vi.fn(),
}));
vi.mock("@/lib/ohmtools/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

beforeEach(() => vi.clearAllMocks());

const DATES: SemesterDates = {
  year: 2026,
  lectureStart: "2026-10-05",
  lectureEnd: "2026-10-16",
  events: [],
};
const LECTURE = lectureRange(DATES)!;
const calendar = () => vi.mocked(downloadText).mock.calls[0][1];

it("a profile's file has its name and content", () => {
  const plan = profile("Plan A", [timetable("BEI3", [subject("MA3")])]);
  downloadProfile(plan);
  expect(downloadText).toHaveBeenCalledWith("Plan A.profile", profileFileText(plan));
  expect(toast.success).toHaveBeenCalledWith(m.toast_json_saved());
});

it("a calendar holds the lecture period and the listed dates around it", async () => {
  const exam = subject("EXAM", { repeat: dated("2027-02-10") });
  const plan = profile("Plan A", [timetable("BEI3", [subject("MA3"), exam])]);
  await downloadCalendar(plan, DATES, LECTURE, true);
  expect(downloadText).toHaveBeenCalledWith("Plan A.ics", expect.any(String), "text/calendar");
  expect(calendar()).toContain("SUMMARY:EXAM");
  expect(toast.success).toHaveBeenCalledWith(m.toast_ics_saved({ count: 3 }));
});

it("a calendar of a range the user typed ends with it", async () => {
  const exam = subject("EXAM", { repeat: dated("2027-02-10") });
  const plan = profile("Plan A", [timetable("BEI3", [subject("MA3"), exam])]);
  await downloadCalendar(plan, DATES, LECTURE, false);
  expect(calendar()).not.toContain("SUMMARY:EXAM");
  expect(toast.success).toHaveBeenCalledWith(m.toast_ics_saved({ count: 2 }));
});

it("a class without a weekday is named, as the file cannot hold it", async () => {
  const block = subject("BLOCK", { repeat: weekly("other") });
  await downloadCalendar(profile("Plan A", [timetable("T", [block, block])]), DATES, LECTURE, true);
  expect(downloadText).not.toHaveBeenCalled();
  expect(toast.error).toHaveBeenCalledWith(m.toast_ics_empty());
  expect(toast.warning).toHaveBeenCalledWith(m.toast_ics_undated({ count: 1 }), {
    description: m.toast_ics_undated_hint({ classes: subjectLabel(block) }),
  });
});

it("a failure is said, not thrown", async () => {
  vi.mocked(downloadText).mockImplementationOnce(() => {
    throw new Error("no room");
  });
  const plan = profile("Plan A", [timetable("BEI3", [subject("MA3")])]);
  await downloadCalendar(plan, DATES, LECTURE, true);
  expect(toast.error).toHaveBeenCalledWith(m.toast_ics_failed());
});

describe("shareLinkOf", () => {
  beforeEach(() => vi.stubGlobal("window", { location: { origin: "https://example.org" } }));
  afterEach(() => vi.unstubAllGlobals());

  it("is none without a timetable", () => {
    expect(shareLinkOf(undefined)).toBeNull();
    expect(shareLinkOf(profile("Mia", []))).toBeNull();
  });

  it("says when the link is too long to be sent", () => {
    const plan = profile("Plan A", [timetable("BEI3", [subject("MA3")])]);
    const query = encodeShare(plan);
    expect(shareLinkOf(plan)).toEqual({ query, url: shareUrl(query), tooLong: false });
    const many = Array.from({ length: 200 }, (_, i) => timetable(`T${i}`, [subject(`M${i}`)]));
    expect(shareLinkOf(profile("Many", many))?.tooLong).toBe(true);
  });
});

it("a profile's file is read back with its groups", () => {
  const first = timetable("BEI1", [subject("M1"), subject("PH")]);
  first.subjects = first.subjects.with(1, { enabled: false });
  const simon = profile("Simon", [first, timetable("BEI3", [subject("ET1")])]);
  const read = parseProfileFile(JSON.parse(profileFileText(simon)), "Simon.json", [])!;
  expect(read.name).toBe("Simon");
  expect(getSharedTimetables(read)).toEqual(getSharedTimetables(simon));
});

it("with a catalog of one's own the receiver needs its timetables too", () => {
  const listed = [subject("M1")];
  const { catalog } = fakeCatalog({ "timetables/BEI3.json": listed });
  const mixed = profile("Mixed", [timetable("BEI3", listed), timetable("Mine", [subject("ET1")])]);
  const names = (ownCatalog: boolean) =>
    timetablesToSend(mixed, catalog, ownCatalog).map((one) => one.name);
  expect(names(false)).toEqual(["Mine"]);
  expect(names(true)).toEqual(["BEI3", "Mine"]);
});
