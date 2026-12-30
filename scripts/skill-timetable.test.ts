import { spawnSync } from "node:child_process";
import path from "node:path";
import { expect, it } from "vitest";

import { temporaryFolder, writeFiles } from "./testing";

const FOLDER = path.resolve(
  import.meta.dirname,
  "../skill/zeiteisen-generator/timetable",
);

/** What this Python code writes as JSON, with the skill's script as `parse` */
function run(code: string, ...args: string[]) {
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
    ["-B", "-c", `import json, sys, parse\n${code}`, ...args],
    {
      encoding: "utf8",
      env: { ...process.env, PYTHONPATH: `${packages}:${FOLDER}` },
    },
  );
  expect(stderr).toBe("");
  return JSON.parse(stdout);
}

/** What the skill reads from the text of one class, and what it asks about it */
function readClass(...lines: string[]) {
  const [lecturers, room, isOnDemand, isAsked] = run(
    `asked = []
_, _, lecturers, room, on_demand, _ = parse.parse_box(parse.joined_wraps(sys.argv[1:]), asked, "here")
print(json.dumps([lecturers, room, on_demand, len(asked) > 0]))`,
    ...lines,
  );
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

it.each([
  ["Stand: 03.07.2026 Winter26/27 Fakultät abc ABC3", "ABC3", "winter", 2026],
  ["Wintersemester 2026/27 Fakultät abc ABC3/4", "ABC3/4", "winter", 2026],
  ["Sommer 2027 Fakultät abc ABC3", "ABC3", "summer", 2027],
  ["Fakultät abc", null, null, null],
])(
  "a timetable's code and semester stand in its header: %s",
  (header, code, half, year) => {
    expect(
      run("print(json.dumps(parse.read_header(sys.argv[1])))", header),
    ).toEqual([code, half, year]);
  },
);

it("a class that names a block, a Saturday or “n.V.” is no column of the timetable", () => {
  const daysOf = (...texts: string[]) =>
    run(
      "print(json.dumps([parse.day_of(text) for text in sys.argv[1:]]))",
      ...texts,
    );
  expect(daysOf("Montag", "Block/n.V./Samstag", "Saturday", "Block")).toEqual([
    "monday",
    "other",
    "other",
    "other",
  ]);
  expect(
    daysOf(
      "MOD1:SU Blocksberg Eva XY.123",
      "MOD1:SU [auch Samstag] Muster Max XY.123",
      "MOD1:SU Muster Max n.V.",
    ),
  ).toEqual([null, null, null]);
});

it("a later page of a timetable without text is asked about like one with classes", () => {
  expect(
    run(
      `asked = []
parse.ask_about_later_pages(sys.argv[1:], parse.re.compile(":SU"), asked)
print(json.dumps([text.split()[1] for text in asked]))`,
      "Legende",
      " \n",
      "MOD1:SU",
    ),
  ).toEqual(["3", "4"]);
});

it("a timetable's codes and names are read as those of a faculty's list, however the PDF writes them", () => {
  const written = ["MOD2\u2010NZ:SU", "Mu\u0308ller", "Sto\uFB00", "m\u00B2"];
  expect(
    run(
      "print(json.dumps([parse.plain(text) for text in sys.argv[1:]]))",
      ...written,
    ),
  ).toEqual(["MOD2-NZ:SU", "M\u00FCller", "Stoff", "m\u00B2"]);
});

it("no part of a class's title is left out without a word", () => {
  const isAsked = run(
    `asked = []
parse.parse_box(sys.argv[1:], asked, "here")
print(json.dumps(len(asked) > 0))`,
    "MOD1:SU:2.1:A",
    "Muster Max",
    "XY.123",
  );
  expect(isAsked).toBe(true);
});

it("a sign that stands for nothing in a timetable's PDF does not stop the reading", () => {
  const xml = `<doc><page><line>${["\u000F", "Muster", "Ste\u000Fen"]
    .map((text) => `<word xMin="1" yMin="1" xMax="9" yMax="9">${text}</word>`)
    .join("")}</line></page></doc>`;
  expect(
    run(
      `parse.subprocess.run = lambda *_, **options: parse.subprocess.CompletedProcess([], 0, sys.argv[1])
print(json.dumps([line["text"] for line in parse.text_lines("a.pdf")]))`,
      xml,
    ),
  ).toEqual(["Muster Ste\uFFFDen"]);
  expect(readClass("MOD1:SU", "Muster Ste\uFFFDen", "XY.123").isAsked).toBe(
    true,
  );
});

it("the lines of a turned box are read from the first to the last, whichever way it is turned", () => {
  /** Its lines side by side, `isDown`: each from top to bottom, so the first at the right */
  const readTurned = (isDown: boolean, ...lines: string[]) =>
    run(
      `down, texts = json.loads(sys.argv[1]), sys.argv[2:]
lines = []
for i, text in enumerate(texts):
    left = 100 - 20 * i if down else 20 * i
    words, y = [], 10 if down else 190
    for word in text.split():
        end = y + 8 * len(word) * (1 if down else -1)
        words.append({"text": word, "x0": left, "x1": left + 18, "y0": min(y, end), "y1": max(y, end)})
        y = end + (5 if down else -5)
    lines.append(parse.line_of(words))
print(json.dumps(parse.texts_in((-5, 0, 125, 200), lines)))`,
      JSON.stringify(isDown),
      ...lines,
    );
  const lines = ["MOD1:Pr:10.2", "Muster Max", "Beispiel Erika", "XY.123"];
  const withShort = ["MOD1:Pr:10.2", "Li", "Muster Max", "XY.123"];
  expect(readTurned(false, ...lines)).toEqual(lines);
  expect(readTurned(false, ...withShort)).toEqual(withShort);
  expect(readTurned(true, ...lines)).toEqual(lines);
});

it("a lecturer's name that goes on in the next line does not become two lecturers without a word", () => {
  const { lecturers, isAsked } = readClass(
    "MOD1:SU",
    "Mustermann-Beispiel",
    "Maximilian",
    "XY.123",
  );
  expect(isAsked || lecturers === "Mustermann-Beispiel Maximilian").toBe(true);
});

it("a placeholder beside a lecturer is no part of a name", () => {
  const both = { ...READ, lecturers: "Muster Max, NN_12" };
  expect(readClass("MOD1:SU", "Muster Max", "NN_12", "XY.123")).toEqual(both);
});

/** What two boxes side by side, the second from 100 on, hold of these lines, and whether it is asked about */
function readBoxes(...lines: [left: number, right: number, text: string][][]) {
  const [first, second, isAsked] = run(
    `asked, boxes = [], [(0, 0, 98, 50), (100, 0, 198, 50)]
lines = [parse.line_of([{"text": text, "x0": x0, "x1": x1, "y0": 10, "y1": 20} for x0, x1, text in words])
         for words in json.loads(sys.argv[1])]
lines = parse.lines_by_box(lines, boxes, asked)
print(json.dumps([*(parse.texts_in(box, lines) for box in boxes), len(asked) > 0]))`,
    JSON.stringify(lines),
  );
  return { first, second, isAsked };
}

it.fails(
  "a name that runs over the one in the next box is not mixed with it without a word",
  () => {
    // As pdftotext gives "Muster-Beispielmann Anna Maria" and "Beispiel Erika"
    const { second, isAsked } = readBoxes(
      [[5, 115, "Muster-Beispielmann"]],
      [[103, 146, "Beispiel"]],
      [
        [118, 147, "Anna"],
        [149, 177, "Erika"],
      ],
      [[150, 181, "Maria"]],
    );
    expect(isAsked || second.join(" ") === "Beispiel Erika").toBe(true);
  },
);

it("names side by side in two boxes are told apart without a question", () => {
  expect(
    readBoxes(
      [
        [5, 40, "Muster"],
        [43, 96, "Maximilian"],
      ],
      [
        [103, 146, "Beispiel"],
        [149, 177, "Erika"],
      ],
    ),
  ).toEqual({
    first: ["Muster Maximilian"],
    second: ["Beispiel Erika"],
    isAsked: false,
  });
});
