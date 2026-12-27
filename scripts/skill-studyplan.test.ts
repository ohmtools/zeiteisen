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

const wordsOf = (lines: Line[], tops = lines.map((_, i) => 60 + 20 * i)) =>
  lines
    .flatMap((line, i) => line.map(([left, text]) => word(left, tops[i], text)))
    .join("");

const modulesIn = (lines: Line[], tops?: number[]) =>
  modulesOn(wordsOf(lines, tops));

function modulesOn(...pages: string[]) {
  const folder = temporaryFolder();
  writeFiles(folder, {
    // Stands in for the program of poppler, which not every machine has.
    "bin/pdftotext": `#!/bin/sh\ncat "${folder}/words"\n`,
    words: `<doc>${pages.map((words) => `<page>${words}</page>`).join("")}</doc>`,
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

/** A list of electives with these cells in its header, and its rows */
const listOf = (header: Line, ...rows: Line[]): Line[] => [
  [[40, "Katalog"]],
  header,
  ...rows,
];

it("a name is read whole below a header of several words", () => {
  const { names } = read(
    listOf(
      [
        [80, "Nr."],
        [140, "Modul"],
        [168, "/"],
        [176, "Teilmodul"],
        [400, "SWS"],
        [440, "LP"],
      ],
      [
        [80, "1"],
        [140, "Elektronik"],
        [193, "1"],
        [405, "4"],
        [442, "5"],
      ],
    ),
  );
  expect(names).toEqual(["Elektronik 1"]);
});

it("a name ends before its hours, also where the hours are wider than their header", () => {
  const { names } = read(
    listOf(
      [
        [80, "Nr."],
        [140, "Modulname"],
        [400, "SWS"],
        [440, "LP"],
      ],
      [
        [80, "1"],
        [140, "Optik"],
        [388, "4"],
        [396, "SU,"],
        [414, "Ü"],
        [442, "5"],
      ],
    ),
  );
  expect(names).toEqual(["Optik"]);
});

it("a header whose “SWS” stands in two lines of a narrow column is read", () => {
  const { names } = read(
    listOf(
      [
        [80, "Nr."],
        [140, "Modulname"],
        [400, "SW"],
        [440, "LP"],
      ],
      [[402, "S"]],
      [
        [80, "1"],
        [140, "Statik"],
        [405, "4"],
        [442, "5"],
      ],
    ),
    [60, 80, 91, 110],
  );
  expect(names).toEqual(["Statik"]);
});

const UNKNOWN = listOf(
  [
    [80, "Nr."],
    [140, "Modulname"],
    [400, "SWS"],
    [440, "Leistungs-"],
  ],
  [[440, "punkte"]],
  [
    [80, "1"],
    [140, "Statik"],
    [405, "4"],
    [442, "5"],
  ],
);

it.each([
  ["above", [...UNKNOWN, ...tableOf("3.1 Katalog", [], [["4", "Optik", "5"]])]],
  ["below", [...tableOf("3.1 Katalog", [], [["4", "Optik", "5"]]), ...UNKNOWN]],
])(
  "a table with a header that is not known is asked about, %s one that is read",
  (_, lines) => {
    expect(read(lines)).toEqual({ names: ["Optik"], isAsked: true });
  },
);

it.each<[string, Line]>([
  [
    "Modul",
    [
      [80, "Modul"],
      [140, "Modul/Teilmodul"],
    ],
  ],
  [
    "Modul, close by",
    [
      [110, "Modul"],
      [140, "Modul/Teilmodul"],
    ],
  ],
  [
    "Modul Nr.",
    [
      [80, "Modul"],
      [108, "Nr."],
      [140, "Modul"],
    ],
  ],
])(
  "the names stand below their own header, not below that of the numbers: %s",
  (_, header) => {
    const { names } = read(
      listOf(
        [...header, [400, "SWS"], [440, "LP"]],
        [
          [85, "3"],
          [140, "Optik"],
          [405, "4"],
          [442, "5"],
        ],
      ),
    );
    expect(names).toEqual(["Optik"]);
  },
);

const HEADER: Line = [
  [80, "Nr."],
  [140, "Modulname"],
  [400, "SWS"],
  [440, "LP"],
];

it("a name whose lines each have their hours is read around the module's number", () => {
  const lines = listOf(
    HEADER,
    [
      [140, "Grundlagen"],
      [405, "3"],
    ],
    [
      [80, "1"],
      [442, "4"],
    ],
    [
      [140, "der"],
      [160, "Optik"],
      [405, "1"],
    ],
  );
  expect(read(lines, [60, 80, 100, 106, 112])).toEqual({
    names: ["Grundlagen der Optik"],
    isAsked: false,
  });
});

it("a line with hours below a module is asked about: it can be one without a number", () => {
  const lines = listOf(
    HEADER,
    [
      [80, "1"],
      [140, "Optik"],
      [405, "4"],
      [442, "5"],
    ],
    [
      [140, "Statik"],
      [405, "4"],
    ],
  );
  expect(read(lines, [60, 80, 100, 114]).isAsked).toBe(true);
});

it("a module without a name is asked about", () => {
  const lines = listOf(HEADER, [
    [80, "1"],
    [405, "4"],
    [442, "5"],
  ]);
  expect(read(lines)).toEqual({ names: [""], isAsked: true });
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

it("a whole module stays, also when a part of it stood in another group before", () => {
  const [title, header, part] = tableOf(
    "3.1 Katalog",
    [],
    [["MOD2/1", "Optik", "5"]],
  );
  const group: Line = [
    [80, "MOD1"],
    [140, "Gruppe"],
  ];
  const lines = [
    ...[title, header, group, part],
    ...tableOf(
      "3.2 Katalog",
      [],
      [
        ["MOD2/1", "Optik", "5"],
        ["MOD2", "Statik", "5"],
      ],
    ),
  ];
  expect(read(lines)).toEqual({
    names: ["Gruppe", "Optik", "Statik"],
    isAsked: false,
  });
});

it("a group heading among the names has no credits of the row below, also where that row has several", () => {
  const lines = listOf(
    [...HEADER, [480, "SWS"], [520, "LP"]],
    [
      [140, "MOD2"],
      [165, "Gruppe"],
    ],
    [
      [80, "ABC3/1"],
      [140, "Statik"],
      [405, "4"],
      [442, "5"],
      [485, "4"],
      [522, "2"],
    ],
  );
  expect(modulesIn(lines).modules).toMatchObject([
    { id: "MOD2", rows: 0, parts: ["ABC3/1"] },
    { id: "ABC3/1", parent: "MOD2" },
  ]);
});

it("a caption is no name of the module it speaks of, also where that has several credits", () => {
  const { names } = read(
    listOf(
      [...HEADER, [480, "SWS"], [520, "LP"]],
      [
        [80, "MOD7"],
        [103, "oder"],
        [126, "MOD8"],
      ],
      [
        [80, "MOD7"],
        [140, "Optik"],
        [442, "5"],
        [522, "2"],
      ],
    ),
  );
  expect(names).toEqual(["Optik"]);
});

it.each(["LP*", "LP1)", "Credits", "CP", "ECTS/LP", "Punkte"])(
  "a table is asked about, wherever its columns stand, if its credits are headed “%s”",
  (credits) => {
    const lines: Line[] = [
      ...tableOf("Studienverlaufsplan", [[40, "Sem."]], [["1", "Statik", "5"]]),
      [
        [40, "3.1"],
        [70, "Wahlpflichtmodule"],
      ],
      [
        [40, "Nr."],
        [80, "Modulname"],
        [300, "SWS"],
        [350, credits],
      ],
      [
        [40, "7"],
        [80, "Optik"],
        [305, "4"],
        [352, "5"],
      ],
    ];
    const { names, isAsked } = read(lines);
    expect(names.includes("Optik") || isAsked).toBe(true);
  },
);

it("a name that goes on below the repeated header of the next page is not cut without a word", () => {
  const first = tableOf(
    "Studienverlaufsplan",
    [[40, "Sem."]],
    [
      ["1", "Statik", "5"],
      ["2", "Optik der", "5"],
    ],
  );
  const [, header, next] = tableOf("", [[40, "Sem."]], [["3", "Laser", "5"]]);
  const { modules, isAsked } = modulesOn(
    wordsOf(first),
    wordsOf([header, [[140, "festen Stoffe"]], next]),
  );
  expect(modules[1].name === "Optik der festen Stoffe" || isAsked).toBe(true);
});

it("a sign that stands for nothing in a PDF's text, as some fonts have it for a bullet, does not stop the reading", () => {
  const lines = tableOf("\u000F Katalog", [], [["1", "Statik", "5"]]);
  expect(read(lines)).toEqual({ names: ["Statik"], isAsked: false });
  const ligature = tableOf("Katalog", [], [["1", "Sto\u000Fe", "5"]]);
  expect(read(ligature).isAsked).toBe(true);
});

it("a module over two semesters keeps the credits of both, or is asked about, however the column of the semesters is headed", () => {
  const plan = (heading: string) =>
    modulesIn([
      [[40, "Studienverlaufsplan"]],
      [
        [40, heading],
        [80, "Nr."],
        [140, "Modulname"],
        [400, "SWS"],
        [440, "LP"],
      ],
      ...["1", "2"].map((semester): Line => [
        [40, semester],
        [80, "7"],
        [140, "Statik"],
        [405, "4"],
        [442, "5"],
      ]),
    ]);
  expect(plan("Sem.").modules).toMatchObject([{ id: "7", lp: 10 }]);
  for (const heading of ["FS", "Fachsem.", "Studiensemester"]) {
    const { modules, isAsked } = plan(heading);
    expect(modules[0].lp === 10 || isAsked).toBe(true);
  }
});

it("a table with a sum that lists a module twice is asked about where its first column is not known", () => {
  const rows: [string, string, string][] = [
    ["7", "Statik", "5"],
    ["7", "Statik", "5"],
  ];
  const plan = tableOf("Übersicht", [[40, "Zeit"]], rows);
  expect(modulesIn(plan).isAsked).toBe(false);
  const sum: Line = [
    [140, "Summe"],
    [405, "8"],
    [442, "10"],
  ];
  expect(modulesIn([...plan, sum]).isAsked).toBe(true);
});

it("the sum of the whole plan below that of the last semester is no sign of a missing row", () => {
  const sum = (credits: string, ...words: [left: number, text: string][]) =>
    [[140, "Summe"], ...words, [405, "8"], [442, credits]] as Line;
  const semester = (number: string, first: number): Line[] => [
    ...["Statik", "Optik"].map((name, i): Line => [
      [40, number],
      [80, String(first + i)],
      [140, `${name}${number}`],
      [405, "4"],
      [442, "5"],
    ]),
    sum("10"),
  ];
  const [title, header] = tableOf("Studienverlaufsplan", [[40, "Sem."]], []);
  const plan = [title, header, ...semester("1", 1), ...semester("2", 3)];
  expect(modulesIn(plan).isAsked).toBe(false);
  expect(modulesIn([...plan, sum("20", [168, "gesamt"])]).isAsked).toBe(false);
  // The rows of a third semester were not read.
  expect(modulesIn([...plan, sum("10")]).isAsked).toBe(true);
});
