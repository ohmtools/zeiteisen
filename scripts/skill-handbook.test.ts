import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

import { temporaryFolder, writeFiles } from "./testing";

const SCRIPT = path.resolve(
  import.meta.dirname,
  "../skill/zeiteisen-generator/degree/handbook_digest.py",
);

/** What the skill keeps of a module handbook with these pages */
function digestOf(...pages: string[]) {
  const folder = temporaryFolder();
  writeFiles(folder, {
    // Stands in for the program of poppler, which not every machine has.
    "bin/pdftotext": `#!/bin/sh\ncat "${folder}/layout"\n`,
    layout: pages.map((page) => `${page}\f`).join(""),
  });
  fs.chmodSync(path.join(folder, "bin/pdftotext"), 0o755);
  const { stderr } = spawnSync(
    "python3",
    ["-B", SCRIPT, "handbook.pdf", "--out", "digest.txt"],
    {
      cwd: folder,
      encoding: "utf8",
      env: { ...process.env, PATH: `${folder}/bin:${process.env.PATH}` },
    },
  );
  expect(stderr).toBe("");
  return fs.readFileSync(path.join(folder, "digest.txt"), "utf8");
}

it("a handbook's hours of exercises stay, also in one line with the lecturers", () => {
  const digest = digestOf(`     Musterkunde
     Leistungspunkte       Leistungsnachweis    Lehrform / SWS     Aufwand / h
     5                     schrP 90             SU          4      Gesamt        150
     Modulverantwortlich   Dozent*in            Ü           2      Präsenz        75
     Muster                Beispiel             Pr          1      Eigenstudium   75

     Inhalt
     Muster und Beispiele
`);
  expect(digest).toMatch(/SU +4\b/);
  expect(digest).toMatch(/Ü +2\b/);
  expect(digest).not.toContain("Dozent");
});

it("a handbook's hours stay, also beside the second line of the lecturers", () => {
  const digest = digestOf(`     Musterkunde
     Leistungspunkte   5
     Dozent*in         Beispiel, Eva und         SU      4
                       Muster, Max               Ü       2

     Inhalt            Muster und Beispiele
`);
  expect(digest).toMatch(/SU +4\b/);
  expect(digest).toMatch(/Ü +2\b/);
  expect(digest).not.toContain("Eva");
  expect(digest).not.toContain("Max");
});

it("a handbook's form of exam stays whole beside the lecturers", () => {
  const digest = digestOf(`     Musterkunde
     Leistungspunkte   5
     Dozent*in         Beispiel, Eva       Prüfung   Klausur (90 Minuten) und
                                                     Projektarbeit mit Vortrag
     Lehrform          SU                  Zulassung keine
`);
  expect(digest).toMatch(
    /Klausur \(90 Minuten\) und\s+Projektarbeit mit Vortrag/,
  );
});

it("more lecturers and literature of a handbook go, also below their first line", () => {
  const digest = digestOf(`     Musterkunde
     Leistungspunkte   5
     Dozent*in         Beispiel, Eva und   Prüfung   Klausur
                       Muster, Max
     Literatur         Muster: Technik     Band 1
                       Beispiel: Optik     Band 2
     Lehrform          SU                  Zulassung keine
`);
  expect(digest).toMatch(/Prüfung +Klausur/);
  expect(digest).toContain("Lehrform");
  expect(digest).not.toMatch(/Eva|Max|Band/);
});

it("a handbook's codes at the top of each page stay, its running header and page numbers go", () => {
  const pages = (top: (page: number) => string) =>
    digestOf(
      ...[1, 2, 3, 4].map(
        (page) => `${top(page)}
Lehrform        SU
Inhalt          Muster und Beispiele
Modulhandbuch Musterkunde    Seite ${page} von 4
`,
      ),
    );
  const codes = pages((page) => `Modulkürzel: MOD${page}`);
  expect(codes).toMatch(/MOD1[^]*MOD2[^]*MOD3[^]*MOD4/);
  expect(codes).not.toContain("Seite");
  expect(
    pages((page) => `Fakultät für Beispiele, Stand 2026    ${page}/4`),
  ).not.toContain("Fakultät");
});
