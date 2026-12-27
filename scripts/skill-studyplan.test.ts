import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

import { temporaryFolder, writeFiles } from "./testing";

const SCRIPT = path.resolve(
  import.meta.dirname,
  "../skill/zeiteisen-generator/degree/parse_studyplan.py",
);

type Line = [left: number, text: string][];

const word = (left: number, top: number, text: string) =>
  `<word xMin="${left}" yMin="${top}" xMax="${left + 5 * text.length}" yMax="${top + 10}">${text}</word>`;

/** A table of a study plan: its title, then for each module its number, name and credits */
const tableOf = (
  title: string,
  first: Line,
  rows: [number: string, name: string, credits: string][],
): Line[] => [
  title.split(" ").map((text, i) => [40 + 60 * i, text]),
  [...first, [80, "Nr."], [140, "Modulname"], [400, "SWS"], [440, "LP"]],
  ...rows.map(([number, name, credits]): Line => [
    ...first.map(([left]): [number, string] => [left, "1"]),
    [80, number],
    [140, name],
    [405, "4"],
    [442, credits],
  ]),
];

function modulesIn(lines: Line[], tops = lines.map((_, i) => 60 + 20 * i)) {
  const folder = temporaryFolder();
  const words = lines.flatMap((line, i) =>
    line.map(([left, text]) => word(left, tops[i], text)),
  );
  writeFiles(folder, {
    // Stands in for the program of poppler, which not every machine has.
    "bin/pdftotext": `#!/bin/sh\ncat "${folder}/words"\n`,
    words: `<doc><page>${words.join("")}</page></doc>`,
  });
  fs.chmodSync(path.join(folder, "bin/pdftotext"), 0o755);
  const { status, stderr } = spawnSync(
    "python3",
    ["-B", SCRIPT, "plan.pdf", "--outdir", folder],
    {
      encoding: "utf8",
      env: { ...process.env, PATH: `${folder}/bin:${process.env.PATH}` },
    },
  );
  expect(stderr).toBe("");
  const { modules } = JSON.parse(
    fs.readFileSync(path.join(folder, "plan_plan.json"), "utf8"),
  );
  return { modules, isAsked: status === 2 };
}

function read(lines: Line[], tops?: number[]) {
  const { modules, isAsked } = modulesIn(lines, tops);
  return { names: modules.map(({ name }: { name: string }) => name), isAsked };
}

it.each([
  [
    "a list of electives that counts from 1 again",
    [
      ...tableOf("Studienverlaufsplan", [[40, "Sem."]], [["1", "Statik", "5"]]),
      ...tableOf("3.1 Katalog", [], [["1", "Optik", "5"]]),
    ],
    "Optik",
  ],
  [
    "a second list of electives that counts from 1 again",
    [
      ...tableOf("3.1 Katalog", [], [["1", "Robotik", "5"]]),
      ...tableOf("3.2 Katalog", [], [["1", "Optik", "5"]]),
    ],
    "Optik",
  ],
  [
    "a second semester plan that counts from 1 again",
    [
      ...tableOf("Studienverlaufsplan", [[40, "Sem."]], [["1", "Statik", "5"]]),
      ...tableOf("Studienverlaufsplan", [[40, "Sem."]], [["1", "Optik", "5"]]),
    ],
    "Optik",
  ],
])(
  "no module of a study plan goes without a word: %s",
  (_, lines, elective) => {
    const { names, isAsked } = read(lines);
    expect(names.includes(elective) || isAsked).toBe(true);
  },
);

it("an elective that two lists of a study plan name alike is one module, without a question", () => {
  const lines = [
    ...tableOf("3.1 Katalog", [], [["1", "Muster-Optik", "5"]]),
    ...tableOf("3.2 Katalog", [], [["1", "Muster-optik", "5"]]),
  ];
  expect(read(lines)).toEqual({ names: ["Muster-Optik"], isAsked: false });
});

it.each([
  ["Beispielfach -", "Praktikum", "Beispielfach - Praktikum"],
  ["Muster-", "technik", "Mustertechnik"],
  ["Beispiel-", "Fach", "Beispiel-Fach"],
])("a name in two lines of a study plan: %s %s", (first, second, whole) => {
  const [title, head, row, next] = tableOf(
    "3.1 Katalog",
    [],
    [
      ["1", first, "5"],
      ["2", "Optik", "5"],
    ],
  );
  const lines = [title, head, row, [[140, second]] as Line, next];
  const { names } = read(lines, [60, 80, 100, 111, 140]);
  expect(names).toEqual([whole, "Optik"]);
});

it("the sum of the whole degree is no module that lacks its number", () => {
  const [title, header, row] = tableOf(
    "3.1 Katalog",
    [],
    [["1", "Optik", "5"]],
  );
  const sum: Line = [
    [300, "Gesamtes"],
    [345, "Studium"],
    [404, "149"],
    [441, "210"],
  ];
  expect(read([title, header, row, sum])).toEqual({
    names: ["Optik"],
    isAsked: false,
  });
});

it.each(["FWPM der Gruppe 1", "WPM der Gruppe 1", "Freies WPF"])(
  "a place for an elective is no module of its own: %s",
  (name) => {
    const { modules } = modulesIn(
      tableOf("Studienverlaufsplan", [[40, "Sem."]], [["24", name, "10"]]),
    );
    expect(modules).toMatchObject([{ name, slot: true }]);
  },
);
