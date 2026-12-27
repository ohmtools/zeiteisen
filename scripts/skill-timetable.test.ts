import { spawnSync } from "node:child_process";
import path from "node:path";
import { expect, it } from "vitest";

import { temporaryFolder, writeFiles } from "./testing";

const FOLDER = path.resolve(
  import.meta.dirname,
  "../skill/zeiteisen-generator/timetable",
);

/** What the skill reads from the text of one class, and what it asks about it */
function readClass(...lines: string[]) {
  const packages = temporaryFolder();
  // They look at the picture of the page, not at the text.
  writeFiles(packages, {
    "numpy.py": "",
    "PIL/__init__.py": "",
    "PIL/Image.py": "",
    "scipy/__init__.py": "",
    "scipy/ndimage.py": "",
  });
  const { stdout, stderr } = spawnSync(
    "python3",
    [
      "-B",
      "-c",
      `import json, sys, parse
asked = []
_, _, lecturers, room, on_demand, _ = parse.parse_box(parse.joined_wraps(sys.argv[1:]), asked, "here")
print(json.dumps([lecturers, room, on_demand, len(asked) > 0]))`,
      ...lines,
    ],
    {
      encoding: "utf8",
      env: { ...process.env, PYTHONPATH: `${packages}:${FOLDER}` },
    },
  );
  expect(stderr).toBe("");
  const [lecturers, room, isOnDemand, isAsked] = JSON.parse(stdout);
  return { lecturers, room, isOnDemand, isAsked };
}

const READ = { room: "XY.123", isOnDemand: false, isAsked: false };

it("a comma at the end of a line between two lecturers stays one comma", () => {
  const both = { ...READ, lecturers: "Muster Max, Beispiel Erika" };
  expect(
    readClass("MOD1:SU", "Muster Max", "Beispiel Erika", "XY.123"),
  ).toEqual(both);
  expect(
    readClass("MOD1:SU", "Muster Max,", "Beispiel Erika", "XY.123"),
  ).toEqual(both);
});

it("a class on demand is one however “bei Bedarf” begins, and that is no lecturer", () => {
  const onDemand = { ...READ, isOnDemand: true, lecturers: "Muster Max" };
  for (const words of [
    "#bei Bedarf",
    "bei Bedarf",
    "Bei Bedarf",
    "# bei Bedarf",
  ])
    expect(readClass("MOD1:SU", "Muster Max", "XY.123", words)).toEqual(
      onDemand,
    );
});

it("a class is on demand where “bei Bedarf” goes on in the next line, too", () => {
  const onDemand = { ...READ, isOnDemand: true, lecturers: "Muster Max" };
  for (const words of [
    ["#bei", "Bedarf"],
    ["Bei", "Bedarf"],
    ["#", "bei Bedarf"],
  ])
    expect(readClass("MOD1:SU", "Muster Max", "XY.123", ...words)).toEqual(
      onDemand,
    );
});
