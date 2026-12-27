import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

import { temporaryFolder, writeFiles } from "./testing";

const DEGREE = path.resolve(
  import.meta.dirname,
  "../skill/zeiteisen-generator/degree",
);

const lineOf = (top: number, columns: [left: number, text: string][]) =>
  columns
    .map(
      ([left, text]) =>
        `<word xMin="${left}" yMin="${top}" xMax="${left + 5 * text.length}" yMax="${top + 10}">${text}</word>`,
    )
    .join("");

/** What a script says of a document whose second page is a picture, as from a scanner */
function saidOf(script: string, words: string, layout: string) {
  const folder = temporaryFolder();
  writeFiles(folder, {
    // Stands in for the program of poppler, which not every machine has.
    "bin/pdftotext": `#!/bin/sh\ncase "$*" in *-layout*) cat "${folder}/layout" ;; *) cat "${folder}/words" ;; esac\n`,
    words: `<doc><page>${words}</page><page></page></doc>`,
    layout: `${layout}\n\f\f`,
  });
  fs.chmodSync(path.join(folder, "bin/pdftotext"), 0o755);
  const { stdout, stderr } = spawnSync(
    "python3",
    ["-B", path.join(DEGREE, script), "document.pdf"],
    {
      cwd: folder,
      encoding: "utf8",
      env: { ...process.env, PATH: `${folder}/bin:${process.env.PATH}` },
    },
  );
  expect(stderr).toBe("");
  return stdout;
}

it.each([
  {
    script: "parse_list.py",
    words:
      lineOf(70, [
        [50, "Fachkürzel"],
        [150, "Typ"],
        [200, "Fach"],
      ]) +
      lineOf(100, [
        [50, "MOD1"],
        [150, "SU"],
        [200, "Statik"],
      ]),
    layout: "MOD1      SU      Statik",
  },
  {
    script: "parse_studyplan.py",
    words:
      lineOf(70, [
        [50, "Nr."],
        [140, "Modulname"],
        [400, "SWS"],
        [440, "LP"],
      ]) +
      lineOf(100, [
        [50, "1"],
        [140, "Statik"],
        [405, "4"],
        [442, "5"],
      ]),
    layout: "",
  },
  {
    script: "handbook_digest.py",
    words: "",
    layout: "MOD1 Statik\nUmfang      4 SWS",
  },
])(
  "a page without text is no page without content: $script says which it could not read",
  ({ script, words, layout }) => {
    expect(saidOf(script, words, layout)).toMatch(/\b(?:p\. ?|pages? )2\b/);
  },
);
