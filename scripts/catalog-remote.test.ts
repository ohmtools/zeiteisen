import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

import { runScript, temporaryFolder, writeFiles } from "./testing";

const SET = {
  ZEITEISEN_SSH: "ssh://root@example.org:2222",
  ZEITEISEN_CATALOG_DIR: "it's/catalog",
  ZEITEISEN_CATALOG_USER: "zeiteisen",
};

let folder: string;
let home: string;
/** With a server that is this machine: `ssh` runs its command here, `runuser` in a home of its own. */
function upload(env: Partial<typeof SET>) {
  const log = path.join(folder, "log");
  const { exit, said } = runScript("catalog-remote.ts", [], {
    // Without the repository's `.env.local`
    cwd: folder,
    env: {
      ZEITEISEN_SSH: "",
      ZEITEISEN_CATALOG_DIR: "",
      ZEITEISEN_CATALOG_USER: "",
      ...env,
      LOG: log,
      SERVER_HOME: home,
      PATH: `${folder}/bin:${process.env.PATH}`,
    },
  });
  const calls = fs.existsSync(log) ? fs.readFileSync(log, "utf8") : "";
  return { exit, said, calls: calls.split("\n").filter(Boolean) };
}

beforeEach(() => {
  folder = temporaryFolder();
  home = path.join(folder, "home");
  writeFiles(folder, {
    "bin/ssh": `#!/bin/sh\necho "ssh $1 $2" >> "$LOG"\nshift 2\nexec sh -c "$*"\n`,
    "bin/runuser": `#!/bin/sh\necho "runuser $1 $2 $3 $4 $5" >> "$LOG"\nshift 4\ncd "$SERVER_HOME" && exec sh "$@"\n`,
    "catalog/timetables/EI/Übung 'A'.timetable": "[]",
    "catalog/timetables/notes.txt": "x",
    "home/it's/catalog/timetables/old.timetable": "old",
    "home/it's/catalog/index.json": "old",
  });
  for (const name of ["ssh", "runuser"])
    fs.chmodSync(path.join(folder, "bin", name), 0o755);
});

describe("the upload of a catalog", () => {
  it("copies what the index lists as the server's user, and deletes nothing", () => {
    const file = "timetables/EI/Übung 'A'.timetable";
    const modified = new Date("2026-11-30T12:00:00Z");
    const local = path.join(folder, "catalog", file);
    fs.utimesSync(local, modified, modified);
    fs.chmodSync(local, 0o600);

    const { exit, calls } = upload(SET);
    expect(exit).toBe(0);
    expect(calls).toEqual([
      "ssh -- ssh://root@example.org:2222",
      "runuser -l zeiteisen -s /bin/sh -c",
    ]);
    const there = path.join(home, "it's/catalog");
    expect(
      fs
        .readdirSync(there, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map(({ name }) => name)
        .toSorted(),
    ).toEqual(["index.json", "old.timetable", "Übung 'A'.timetable"]);
    const index = fs.readFileSync(path.join(there, "index.json"), "utf8");
    expect(JSON.parse(index).files).toMatchObject([
      { path: file, modified: modified.toISOString() },
    ]);
    const { mtime, mode } = fs.statSync(path.join(there, file));
    expect(mtime).toEqual(modified);
    expect(mode & 0o777).toBe(0o644);
  });

  it.each(Object.keys(SET))("does nothing without %s", (name) => {
    const { exit, said, calls } = upload({ ...SET, [name]: "" });
    expect(exit).toBe(1);
    expect(said).toEqual([expect.stringContaining(name)]);
    expect(calls).toEqual([]);
    expect(fs.existsSync(path.join(folder, "catalog/index.json"))).toBe(false);
  });

  it("does nothing with a catalog that has no index", () => {
    writeFiles(folder, { "catalog/degrees/EI/x.degree": "{}" });
    const { exit, calls } = upload(SET);
    expect({ exit, calls }).toEqual({ exit: 1, calls: [] });
  });
});

it("git leaves the catalog alone that is uploaded from here: real timetables name people", () => {
  const { status } = spawnSync(
    "git",
    ["check-ignore", "-q", "catalog/timetables/EI/BEI3.timetable"],
    { cwd: path.resolve(import.meta.dirname, "..") },
  );
  expect(status).toBe(0);
});
