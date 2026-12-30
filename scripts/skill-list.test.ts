import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

import { temporaryFolder, writeFiles } from "./testing";

const SCRIPT = path.resolve(
  import.meta.dirname,
  "../skill/zeiteisen-generator/degree/parse_list.py",
);

/** The words of a line, each at its place on the page: [left, text] for each column */
const lineOf = (top: number, columns: [number, string][]) =>
  columns
    .flatMap(([left, text]) => {
      let x = left;
      return text.split(" ").map((word) => {
        const right = x + 5 * word.length;
        const box = `xMin="${x}" yMin="${top}" xMax="${right}" yMax="${top + 10}"`;
        x = right + 2.7;
        return `<word ${box}>${word}</word>`;
      });
    })
    .join("");

type Line = [left: number, text: string][];

/** What the skill reads from a faculty's list with these lines, and whether it asks about it */
function readList(lines: { top: number; columns: Line; layout: string }[]) {
  const folder = temporaryFolder();
  const words = lines.map(({ top, columns }) => lineOf(top, columns));
  writeFiles(folder, {
    // Stands in for the program of poppler, which not every machine has.
    "bin/pdftotext": `#!/bin/sh\ncase "$*" in *-layout*) cat "${folder}/layout" ;; *) cat "${folder}/words" ;; esac\n`,
    words: `<doc><page>${words.join("")}</page></doc>`,
    layout: lines.map(({ layout }) => layout).join("\n"),
  });
  fs.chmodSync(path.join(folder, "bin/pdftotext"), 0o755);
  const { status, stderr } = spawnSync(
    "python3",
    ["-B", SCRIPT, "list.pdf", "--outdir", folder],
    {
      encoding: "utf8",
      env: { ...process.env, PATH: `${folder}/bin:${process.env.PATH}` },
    },
  );
  expect(stderr).toBe("");
  const { entries } = JSON.parse(
    fs.readFileSync(path.join(folder, "list_faculty.json"), "utf8"),
  );
  return {
    codes: entries.map(({ code }: { code: string }) => code),
    names: entries.map(({ de }: { de: string }) => de),
    isAsked: status === 2,
  };
}

/** A row as it is printed; an empty cell has no word. */
const rowOf = (top: number, code: string, type: string, name: string) => ({
  top,
  columns: (
    [
      [50, code],
      [150, type],
      [200, name],
    ] as Line
  ).filter(([, words]) => words),
  layout: code.padEnd(20) + type.padEnd(10) + name,
});

/** The names that the skill reads from a faculty's list; a name of two lines stands in two. */
function namesOf(rows: [code: string, ...name: string[]][], apart = 11) {
  const table = [["Fachkürzel", "Fach"], ...rows].flatMap(
    ([code, ...lines], row) =>
      lines.map((text, line) => ({
        top: 70 + 30 * row + apart * line,
        code: line ? "" : code,
        type: line ? "" : row ? "SU" : "Typ",
        text,
      })),
  );
  return readList(
    table.map(({ top, code, type, text }) => rowOf(top, code, type, text)),
  ).names;
}

it("a word divided at the end of a line in a faculty's list is one word again", () => {
  expect(
    namesOf([
      ["MOD1", "Statik"],
      ["MOD2", "Beispiel-", "Fach"],
      ["MOD3", "Beispiel-", "und Musterkunde"],
      ["MOD4", "Grundlagen der Muster-", "technik"],
      ["MOD5", "ABC-", "gestützte Musterkunde"],
    ]),
  ).toEqual([
    "Statik",
    "Beispiel-Fach",
    "Beispiel- und Musterkunde",
    "Grundlagen der Mustertechnik",
    "ABC-gestützte Musterkunde",
  ]);
});

it("a hyphen in a faculty's list divides no word where the next text is hardly lower", () => {
  const rows: Parameters<typeof namesOf>[0] = [["MOD1", "Muster-", "technik"]];
  expect(namesOf(rows, 3)).toEqual(["Muster- technik"]);
  expect(namesOf(rows, 4)).toEqual(["Mustertechnik"]);
});

it("a soft hyphen or a typographic one divides a word in a faculty's list like a plain one", () => {
  expect(
    namesOf([
      ["MOD1", "Muster\u00AD", "technik"],
      ["MOD2", "Muster\u2010", "technik"],
      ["MOD3", "Beispiel\u2010", "Fach"],
    ]),
  ).toEqual(["Mustertechnik", "Mustertechnik", "Beispiel-Fach"]);
});

it("umlauts in two parts and letters joined to one sign are read as what they mean in a faculty's list", () => {
  expect(
    namesOf([
      ["MOD1", "Statik"],
      ["MOD2", "Optik U\u0308bung"],
      ["MOD3", "Gra\uFB01k"],
    ]),
  ).toEqual(["Statik", "Optik", "Grafik"]);
});

it("a code printed once for several rows of a faculty's list keeps its name", () => {
  expect(
    namesOf([
      ["MOD1", "Statik"],
      ["MOD2", "Laser"],
      ["", "Laser Praktikum"],
      ["MOD3", "Optik"],
    ]),
  ).toEqual(["Statik", "Laser", "Optik"]);
});

it("no code of a faculty's list is lost without a word where two tables stand side by side", () => {
  const rows = [
    ["Fachkürzel", "Typ", "Fach"],
    ["MOD1", "SU", "Statik"],
    ["MOD2", "SU", "Optik"],
  ];
  const others = [rows[0], ["MOD8", "SU", "Laser"], ["MOD9", "SU", "Robotik"]];
  const { codes, isAsked } = readList(
    rows.map((row, i) => ({
      top: 70 + 30 * i,
      columns: [50, 110, 140, 300, 360, 390].map((left, column) => [
        left,
        [...row, ...others[i]][column],
      ]),
      layout: [...row, ...others[i]].map((text) => text.padEnd(14)).join(""),
    })),
  );
  expect(codes.includes("MOD9") || isAsked).toBe(true);
});

it("a code in the middle of its rows in a faculty's list is asked about", () => {
  const { codes, isAsked } = readList([
    rowOf(70, "Fachkürzel", "Typ", "Fach"),
    rowOf(100, "MOD1", "SU", "Statik"),
    rowOf(130, "", "SU", "Laser"),
    rowOf(145, "MOD2", "", ""),
    rowOf(160, "", "Pr", "Laser Praktikum"),
  ]);
  expect({ codes, isAsked }).toEqual({
    codes: ["MOD1", "MOD2"],
    isAsked: true,
  });
});

it("a sign that stands for nothing in the PDF of a faculty's list does not stop the reading", () => {
  const listWith = (name: string) =>
    readList([
      rowOf(70, "Fachkürzel", "Typ", "Fach"),
      rowOf(100, "MOD1", "SU", name),
    ]);
  const read = { names: ["Statik"], isAsked: false };
  expect(listWith("\u000F Statik")).toMatchObject(read);
  expect(listWith("Sto\u000Fe").isAsked).toBe(true);
});

it("a name in a faculty's list keeps its first word where a number is written onto it", () => {
  expect(namesOf([["MUST", "Muster1 der Technik"]])).toEqual([
    "Muster1 der Technik",
  ]);
  expect(
    namesOf([
      ["101xyz", "101xya Statik"],
      ["Mod1", "Mod2 Optik"],
    ]),
  ).toEqual(["Statik", "Optik"]);
});

it("a code of a faculty's list is not cut out of a longer one or of a word with a number", () => {
  expect(
    namesOf([
      ["MOD1", "MOD10/2 Beispielfach"],
      ["ELT", "ELT2-Labor"],
      ["WEB", "Web2.0 Technik"],
      ["ABC2", "ABC2.10 Statik"],
    ]),
  ).toEqual(["Beispielfach", "ELT2-Labor", "Web2.0 Technik", "Statik"]);
});

it.fails(
  "a name in a faculty's list keeps its code where the rest is no name",
  () => {
    expect(
      namesOf([
        ["ABC", "ABC für Beispiele"],
        ["DEF", "DEF 1"],
        ["GHI", "GHI (Einführung)"],
      ]),
    ).toEqual(["ABC für Beispiele", "DEF 1", "GHI (Einführung)"]);
  },
);

it("a code repeated before a name in a faculty's list is no part of it", () => {
  expect(namesOf([["MOD1", "MOD1 Statik"]])).toEqual(["Statik"]);
});
