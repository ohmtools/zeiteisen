import { describe, expect, it } from "vitest";
import { categoryHighlight, categoryStillThere, isHighlighted, sameHighlight } from "@/lib/link";
import { subject, timetable } from "@/lib/primitives/fixtures.test-util";

describe("isHighlighted", () => {
  const highlight = { timetableName: "BEI3", indexes: [1, 4] };

  it("matches the cell's subjects of its own timetable, not the same index in another", () => {
    expect(isHighlighted({ timetableName: "BEI3", index: 4 }, highlight)).toBe(true);
    expect(isHighlighted({ timetableName: "BEI3", index: 2 }, highlight)).toBe(false);
    expect(isHighlighted({ timetableName: "BEI4", index: 4 }, highlight)).toBe(false);
  });
});

describe("sameHighlight", () => {
  it("compares by timetable and indexes, not by identity", () => {
    const a = { timetableName: "BEI3", indexes: [1, 4] };
    expect(sameHighlight(a, { timetableName: "BEI3", indexes: [1, 4] })).toBe(true);
    expect(sameHighlight(a, { timetableName: "BEI3", indexes: [1] })).toBe(false);
    expect(sameHighlight(a, { timetableName: "BEI4", indexes: [1, 4] })).toBe(false);
    expect(sameHighlight(null, null)).toBe(true);
    expect(sameHighlight(a, null)).toBe(false);
  });
});

describe("an open category", () => {
  const timetables = [
    timetable("BEI3", [
      subject("MA3"),
      subject("MA3", { kind: ["Ue"], group: { category: 2, index: 2 } }),
      subject("PHY", { kind: ["Pr"], group: { category: 2, index: 1 } }),
    ]),
  ];
  const second = { timetableName: "BEI3", category: 2 };

  it("stays while its timetable has a class in it", () => {
    expect(categoryStillThere(second, timetables)).toBe(second);
    expect(
      categoryStillThere({ timetableName: "BEI3", category: null }, timetables),
    ).not.toBeNull();
    expect(categoryStillThere({ timetableName: "BEI3", category: 3 }, timetables)).toBeNull();
    expect(categoryStillThere({ timetableName: "BEI4", category: 2 }, timetables)).toBeNull();
    expect(categoryStillThere(null, timetables)).toBeNull();
  });

  it("lights up the classes of all its groups", () => {
    expect(categoryHighlight(second, timetables)).toEqual({
      timetableName: "BEI3",
      indexes: [2, 1],
    });
    expect(categoryHighlight({ timetableName: "BEI3", category: 3 }, timetables)).toBeNull();
    expect(categoryHighlight(null, timetables)).toBeNull();
  });
});
