import { beforeEach, expect, it, vi } from "vitest";
import { m } from "@/i18n";
import { downloadText } from "@/lib/download";
import { downloadCalendar, downloadProfile } from "@/lib/export";
import { toast } from "@/lib/ohmtools/toast";
import { dated, profile, subject, timetable, weekly } from "@/lib/primitives/fixtures.test-util";
import type { SemesterDates } from "@/lib/primitives/meta";
import { lectureRange } from "@/lib/primitives/occurrence";
import { profileFileText } from "@/lib/share";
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
