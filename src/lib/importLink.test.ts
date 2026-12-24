import { describe, expect, it } from "vitest";
import { findShared, holdersOf, notInLink, profileOfFile } from "@/lib/importLink";
import { fakeCatalog, profile, subject, timetable } from "@/lib/primitives/fixtures.test-util";
import { getProfileFile, getSharedTimetables } from "@/lib/primitives/profile";

const inCatalog = timetable("BEI3", [subject("MA3")]);
const onDevice = timetable("Own", [subject("PHY")]);
const uploaded = timetable("Sent", [subject("SEM")]);
const nowhere = timetable("Gone", [subject("ET1")]);
const { catalog } = fakeCatalog({ "timetables/EI/BEI3.json": inCatalog.subjects.toSubjects() });
const shared = getSharedTimetables(profile("Mia", [inCatalog, onDevice, uploaded, nowhere]));

describe("a link's timetables", () => {
  it("are found in the profiles, among the uploads and in the catalog", () => {
    const holders = holdersOf([profile("Plan A", [onDevice])], [uploaded]);
    const found = findShared(shared, holders, catalog);
    expect(found.map((one) => one && [one.source.name, one.local])).toEqual([
      ["BEI3", false],
      ["Own", true],
      ["Sent", true],
      null,
    ]);
  });

  it("do not include every file uploaded for it", () => {
    const other = timetable("Other", [subject("XYZ")]);
    expect(notInLink([uploaded, other], shared)).toEqual([other]);
  });
});

describe("profileOfFile", () => {
  const json = getProfileFile(profile("X", [inCatalog]));

  it("is named after the file, trimmed before it is made unique", () => {
    const taken = [profile("Plan A", [])];
    expect(profileOfFile(json, "Plan B.profile", taken)?.name).toBe("Plan B");
    expect(profileOfFile(json, "Plan A .profile", taken)?.name).toBe("Plan A 2");
  });

  it("is none for another file or one without a name", () => {
    expect(profileOfFile([{}], "Plan B.profile", [])).toBeNull();
    expect(profileOfFile(undefined, "Plan B.profile", [])).toBeNull();
    expect(profileOfFile(json, ".profile", [])).toBeNull();
  });
});
