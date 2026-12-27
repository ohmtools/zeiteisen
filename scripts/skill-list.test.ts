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

/** The names that the skill reads from a faculty's list; a name of two lines stands in two. */
function namesOf(rows: [code: string, ...name: string[]][], apart = 11) {
  const folder = temporaryFolder();
  const table = [["Fachkürzel", "Fach"], ...rows].flatMap(
    ([code, ...lines], row) =>
      lines.map((text, line) => ({
        top: 70 + 30 * row + apart * line,
        code: line ? "" : code,
        type: line ? "" : row ? "SU" : "Typ",
        text,
      })),
  );
  const words = table.map(({ top, code, type, text }) =>
    lineOf(top, [
      ...(code ? ([[50, code]] as [number, string][]) : []),
      ...(type ? ([[150, type]] as [number, string][]) : []),
      [200, text],
    ]),
  );
  const layout = table.map(
    ({ code, type, text }) => code.padEnd(20) + type.padEnd(10) + text,
  );
  writeFiles(folder, {
    // Stands in for the program of poppler, which not every machine has.
    "bin/pdftotext": `#!/bin/sh\ncase "$*" in *-layout*) cat "${folder}/layout" ;; *) cat "${folder}/words" ;; esac\n`,
    words: `<doc><page>${words.join("")}</page></doc>`,
    layout: layout.join("\n"),
  });
  fs.chmodSync(path.join(folder, "bin/pdftotext"), 0o755);
  const { stderr } = spawnSync(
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
  return entries.map(({ de }: { de: string }) => de);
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
