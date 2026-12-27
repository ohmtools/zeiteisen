import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, onTestFinished, vi } from "vitest";

import { readIndex } from "~/lib/catalog/entries";
import { reference } from "../test/reference";
import { listed } from "./catalog/listing";
import { runScript, temporaryFolder, writeFiles } from "./testing";

const MODIFIED = new Date("2026-11-30T12:00:00Z");

interface Given {
  files: Record<string, string>;
  folders?: string[];
  links?: Record<string, string>;
  args: string[];
}
interface Expected {
  exit: number;
  index: { version: 1; files: { path: string }[] } | null;
  said: string[];
}

function catalogOf({ files, folders = [], links = {} }: Given) {
  const folder = path.join(temporaryFolder(), "catalog");
  fs.mkdirSync(folder);
  for (const below of folders)
    fs.mkdirSync(path.join(folder, below), { recursive: true });
  writeFiles(folder, files);
  for (const below of Object.keys(files))
    fs.utimesSync(path.join(folder, below), MODIFIED, MODIFIED);
  for (const [link, target] of Object.entries(links))
    fs.symlinkSync(target, path.join(folder, link));
  return folder;
}

/** "…" stands for words of the machine or of the check of a format. */
const matches = (expected: string, line: string) =>
  new RegExp(
    `^${expected.split("…").map(RegExp.escape).join(".+")}$`,
    "s",
  ).test(line);

describe("the index of a catalog", () => {
  it.each(reference<Given, Expected>("model-catalog-script").cases)(
    "$name",
    ({ given, expected }) => {
      const folder = catalogOf(given);
      const old = given.files["index.json"];
      const { exit, stdout, said } = runScript(
        "catalog.ts",
        given.args.map((arg) => (arg === "<folder>" ? folder : arg)),
      );
      expect(exit).toBe(expected.exit);

      const left = said.map((line) => line.replace(folder, "<folder>"));
      for (const line of expected.said) {
        const place = left.findIndex((one) => matches(line, one));
        expect(place, `${line}\nin\n${left.join("\n")}`).not.toBe(-1);
        left.splice(place, 1);
      }
      expect(left).toEqual([]);

      const file = path.join(folder, "index.json");
      const isPrinted = given.args.includes("--stdout");
      const written = fs.existsSync(file)
        ? fs.readFileSync(file, "utf8")
        : undefined;
      if (!expected.index) {
        expect(written).toBe(old);
        return;
      }
      if (isPrinted) expect(written).toBe(old);
      const text = isPrinted ? stdout : written!;
      const { generated } = JSON.parse(text);
      expect(generated).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
      const { version, ...rest } = expected.index;
      // As text: the order of its fields counts, too.
      expect(text).toBe(
        `${JSON.stringify({ version, generated, ...rest }, null, 2)}\n`,
      );
      expect(readIndex(JSON.parse(text))?.files).toHaveLength(
        expected.index.files.length,
      );
    },
  );

  it("leaves out a folder that cannot be read, and only that", () => {
    const folder = catalogOf({
      files: {
        "timetables/a.timetable": "[]",
        "timetables/EI/b.timetable": "[]",
        "timetables/WI/c.timetable": "[]",
      },
      args: [],
    });
    // Root, who may run the tests, reads every folder.
    const { readdirSync } = fs;
    vi.spyOn(fs, "readdirSync").mockImplementation(((
      ...args: Parameters<typeof readdirSync>
    ) => {
      if (String(args[0]).endsWith("EI")) throw new Error("EACCES");
      return readdirSync(...args);
    }) as typeof readdirSync);
    onTestFinished(() => void vi.restoreAllMocks());
    const said: string[] = [];
    const index = listed(folder, (line) => said.push(line));
    expect(index?.files.map(({ path }) => path)).toEqual([
      "timetables/WI/c.timetable",
      "timetables/a.timetable",
    ]);
    expect(said).toContain("skipped timetables/EI: EACCES");
  });

  it("does not list a file that is not UTF-8: its umlauts would be lost for everybody", () => {
    const folder = catalogOf({ files: {}, args: [] });
    const text = JSON.stringify([
      {
        repeat: {
          type: "A",
          day: "monday",
          startTime: { hour: 8, minute: 0 },
          endTime: { hour: 9, minute: 30 },
        },
        name: "\u00dcbung",
        kind: ["Ue"],
      },
    ]);
    fs.mkdirSync(path.join(folder, "timetables"));
    for (const encoding of ["utf8", "latin1"] as const)
      fs.writeFileSync(
        path.join(folder, `timetables/${encoding}.timetable`),
        Buffer.from(text, encoding),
      );
    const said: string[] = [];
    const index = listed(folder, (line) => said.push(line));
    expect(index?.files.map(({ path }) => path)).toEqual([
      "timetables/utf8.timetable",
    ]);
    expect(said.join("\n")).toContain("skipped timetables/latin1.timetable");
  });

  it.each([
    ["is nested too deep", "[".repeat(50_000) + "]".repeat(50_000)],
    ["names a constructor", '{"constructor":null}'],
  ])("lists the others where one file %s, and names that one", (_, text) => {
    const folder = catalogOf({
      files: { "dates.json": text, "timetables/a.timetable": "[]" },
      args: [],
    });
    const { exit, stdout, said } = runScript("catalog.ts", [
      folder,
      "--stdout",
    ]);
    expect(exit, said.join("\n")).toBe(0);
    expect(
      JSON.parse(stdout).files.map(({ path }: { path: string }) => path),
    ).toContain("timetables/a.timetable");
    expect(said.join("\n")).toContain("dates.json");
  });

  it("of a folder that is not there is none", () => {
    const folder = path.join(temporaryFolder(), "gone");
    for (const args of [[folder], [folder, "--stdout"]])
      expect(runScript("catalog.ts", args)).toEqual({
        exit: 1,
        stdout: "",
        said: [`error: ${folder} is no folder`],
      });
  });

  it.each([["--help"], ["-h"]])("%s prints how it is called", (option) => {
    const { exit, stdout, said } = runScript("catalog.ts", [option]);
    expect({ exit, said }).toEqual({ exit: 0, said: [] });
    expect(stdout).toMatch(/^Usage: /);
  });

  it.each([[[]], [["a", "b"]], [["a", "--out"]]])(
    "%j is no call: it says how it is called",
    (args) => {
      const { exit, stdout, said } = runScript("catalog.ts", args);
      expect({ exit, stdout }).toEqual({ exit: 1, stdout: "" });
      expect(said[0]).toMatch(/^Usage: /);
    },
  );
});
