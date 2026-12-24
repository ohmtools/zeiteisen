import { afterEach, beforeEach, describe, expect, it, test, vi } from "vitest";
import { fakeCatalog, profile, subject, timetable } from "@/lib/primitives/fixtures.test-util";
import { getSharedTimetables, parseProfileFile } from "@/lib/primitives/profile";
import {
  MAX_SHARE_LENGTH,
  decodeShare,
  decodeShareInput,
  encodeShare,
  linkHolder,
  openedLink,
  payloadFromLocation,
  profileFileText,
  shareLinkOf,
  shareUrl,
  timetablesToSend,
} from "@/lib/share";

const first = timetable("BEI1", [subject("M1"), subject("PH")]);
first.subjects = first.subjects.with(1, { enabled: false });
const simon = profile("Simon", [first, timetable("BEI3", [subject("ET1")])]);

describe("encodeShare / decodeShare", () => {
  it("round-trips the shared timetables, no names", () => {
    const query = encodeShare(simon);
    expect(decodeShare(query)).toEqual(getSharedTimetables(simon));
    expect(query).not.toContain("Simon");
    expect(query).not.toContain("BEI1");
  });

  it("is a readable query: version, then `t=<hash>.<bits>`, or the hash alone with all enabled", () => {
    const [one, two] = getSharedTimetables(simon);
    expect(two.subjects).toBeUndefined();
    expect(encodeShare(simon)).toBe(`v=1&t=${one.hash}.${one.subjects}&t=${two.hash}`);
  });

  it("takes a link without timetables for none, it would import an empty profile", () => {
    expect(encodeShare(profile("Empty", []))).toBe("v=1");
    expect(decodeShare("v=1")).toBeNull();
  });

  it("rejects garbage and other versions", () => {
    expect(decodeShare("nope")).toBeNull();
    expect(decodeShare("%E0%A4%A")).toBeNull();
    expect(decodeShare("v=1&t=nodot")).toEqual([{ hash: "nodot" }]);
    expect(decodeShare("v=1&t=.bits")).toBeNull();
    expect(decodeShare("v=2&t=abc.A")).toBeNull();
  });
});

describe("decodeShareInput", () => {
  const query = encodeShare(simon);
  const expected = getSharedTimetables(simon);

  it("takes a whole link, a bare fragment or the query alone", () => {
    expect(decodeShareInput(`https://example.org/app/#${query}`)).toEqual(expected);
    expect(decodeShareInput(`#${query}`)).toEqual(expected);
    expect(decodeShareInput(`  ${query}  `)).toEqual(expected);
  });

  it("takes a link out of a message", () => {
    const link = `https://example.org/s/#${query}`;
    expect(decodeShareInput(`Plan: ${link}`)).toEqual(expected);
    expect(decodeShareInput(`Hier mein Plan: ${link}. Bis morgen!`)).toEqual(expected);
    expect(decodeShareInput(`(${link})`)).toEqual(expected);
    expect(decodeShareInput(`Gruppe #3, #BEI3: ${link}`)).toEqual(expected);
  });

  it("ends a link where the text goes on without a space, [link](link) of Markdown too", () => {
    const link = `https://example.org/s/#${query}`;
    expect(decodeShareInput(`[${link}](${link})`)).toEqual(expected);
    expect(decodeShareInput(`<a href="${link}">${link}</a>`)).toEqual(expected);
    expect(decodeShareInput(`<${link}|Mein Plan>`)).toEqual(expected);
    expect(decodeShareInput(`${link}“schau`)).toEqual(expected);
  });

  it.each(["“", "”", "«", "’", "…", "*", "~", "\u200b", "“.", "🙂"])(
    "leaves out %j standing right behind the link",
    (after) => {
      expect(decodeShareInput(`„https://example.org/s/#${query}${after} schau`)).toEqual(expected);
    },
  );

  it("keeps every character a hash or a selection can end with", () => {
    for (const end of ["-", "_", "%2D", "%5F", "%5f", "a", "Z", "0"]) {
      const last = decodeURIComponent(end);
      expect(decodeShareInput(`#v=1&t=abc${end}`)).toEqual([{ hash: `abc${last}` }]);
      expect(decodeShareInput(`#v=1&t=abc.__${end}`)).toEqual([
        { hash: "abc", subjects: `__${last}` },
      ]);
    }
  });

  it("reads the dot before a selection percent-encoded too", () => {
    expect(decodeShareInput("#v=1&t=abc%2EA_")).toEqual([{ hash: "abc", subjects: "A_" }]);
  });

  it("is null for empty or broken input", () => {
    expect(decodeShareInput("   ")).toBeNull();
    expect(decodeShareInput("https://example.org/#v=1&t=")).toBeNull();
  });
});

describe("payloadFromLocation", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  const open = (hash: string) => {
    vi.stubGlobal("window", { location: { hash } });
    return payloadFromLocation();
  };

  it("reads an opened link, a sentence's full stop at its end too", () => {
    expect(open(`#${encodeShare(simon)}`)).toEqual(getSharedTimetables(simon));
    expect(open(`#${encodeShare(simon)}.`)).toEqual(getSharedTimetables(simon));
  });

  it("reads an opened link whose end the browser percent-encoded", () => {
    expect(open(`#${encodeShare(simon)}${encodeURIComponent("“…")}`)).toEqual(
      getSharedTimetables(simon),
    );
  });

  it("ends an opened link at the first character no link holds, percent-encoded too", () => {
    const query = encodeShare(simon);
    const expected = getSharedTimetables(simon);
    expect(open(`#${query}](https://example.org/s/#${query})`)).toEqual(expected);
    expect(open(`#${query}${encodeURIComponent("“schau")}`)).toEqual(expected);
    expect(open(`#${query}${encodeURIComponent(`](https://example.org/s/#${query})`)}`)).toEqual(
      expected,
    );
  });

  it("is null without a fragment and for a broken one", () => {
    expect(open("")).toBeNull();
    expect(open("#v=2&t=abc")).toBeNull();
  });
});

describe("linkHolder", () => {
  const other = profile("Other", [timetable("BEI1", [subject("M1")])]);
  const copy = { ...simon, name: "Copy" };
  const link = getSharedTimetables(simon);

  it("names the profile that holds just what the link does", () => {
    expect(linkHolder(link, [other, simon], "Other")).toBe("Simon");
    expect(linkHolder(link, [other], "Other")).toBeNull();
  });

  it("stays with the active profile when several hold it", () => {
    expect(linkHolder(link, [simon, copy], "Copy")).toBe("Copy");
    expect(linkHolder(link, [other, simon, copy], "Other")).toBe("Simon");
  });
});

it("profileFileText reads back through parseProfileFile", () => {
  const read = parseProfileFile(JSON.parse(profileFileText(simon)), "Simon.json", [])!;
  expect(read.name).toBe("Simon");
  expect(getSharedTimetables(read)).toEqual(getSharedTimetables(simon));
});

describe("shareUrl", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("opens on /s/, the page with the preview card of a shared timetable", () => {
    vi.stubGlobal("window", { location: { origin: "https://example.org" } });
    expect(shareUrl("v=1&t=abc")).toBe("https://example.org/s/#v=1&t=abc");
  });
});

it("grows with the number of timetables, not their size: four semesters stay far below the limit", () => {
  const subjectsInASemester = 100;
  const semester = Array.from({ length: subjectsInASemester }, (_, i) => subject(`S${i}`));
  const big = profile(
    "Simon",
    ["BEI1", "BEI2", "BEI3", "BEI4"].map((name) => {
      const one = timetable(name, semester);
      one.subjects = one.subjects.with(0, { enabled: false });
      return one;
    }),
  );
  expect(encodeShare(big)).toContain(".");
  expect(encodeShare(big).length).toBeLessThan(MAX_SHARE_LENGTH / 2);
});

test("with a catalog of one's own the receiver needs its timetables too", () => {
  const listed = [subject("M1")];
  const { catalog } = fakeCatalog({ "timetables/BEI3.json": listed });
  const mixed = profile("Mixed", [timetable("BEI3", listed), timetable("Mine", [subject("ET1")])]);
  const names = (ownCatalog: boolean) =>
    timetablesToSend(mixed, catalog, ownCatalog).map((one) => one.name);
  expect(names(false)).toEqual(["Mine"]);
  expect(names(true)).toEqual(["BEI3", "Mine"]);
});

describe("openedLink", () => {
  const link = getSharedTimetables(simon);
  const mia = profile("Mia", []);

  it("is imported where no profile holds what it does", () => {
    expect(openedLink(link, [mia], "Mia")).toEqual({ toImport: link, switchTo: null });
  });

  it("leads to the profile that does, unless that is open already", () => {
    expect(openedLink(link, [mia, simon], "Mia")).toEqual({ toImport: null, switchTo: "Simon" });
    expect(openedLink(link, [mia, simon], "Simon")).toEqual({ toImport: null, switchTo: null });
  });

  it("asks for nothing without a link", () => {
    expect(openedLink(null, [mia], "Mia")).toEqual({ toImport: null, switchTo: null });
  });
});

describe("shareLinkOf", () => {
  beforeEach(() => vi.stubGlobal("window", { location: { origin: "https://example.org" } }));
  afterEach(() => vi.unstubAllGlobals());

  it("is none without a timetable", () => {
    expect(shareLinkOf(undefined)).toBeNull();
    expect(shareLinkOf(profile("Mia", []))).toBeNull();
  });

  it("says when the link is too long to be sent", () => {
    const query = encodeShare(simon);
    expect(shareLinkOf(simon)).toEqual({ query, url: shareUrl(query), tooLong: false });
    const many = Array.from({ length: 200 }, (_, i) => timetable(`T${i}`, [subject(`M${i}`)]));
    expect(shareLinkOf(profile("Many", many))?.tooLong).toBe(true);
  });
});
