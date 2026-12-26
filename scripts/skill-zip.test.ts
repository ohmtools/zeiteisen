import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

import { runScript, temporaryFolder } from "./testing";

const skill = path.resolve(import.meta.dirname, "../skill");

const filesIn = (folder: string) =>
  Object.fromEntries(
    fs
      .readdirSync(folder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.join(entry.parentPath, entry.name))
      .toSorted()
      .map((file) => [
        path.relative(folder, file),
        fs.readFileSync(file, "utf8"),
      ]),
  );

it("holds the skill's files unchanged, the same bytes each time", () => {
  const folder = temporaryFolder();
  const [first, second] = ["Europe/Berlin", "Pacific/Apia"].map((zone, i) => {
    const file = path.join(folder, `${i}/skill.zip`);
    expect(runScript("skill-zip.ts", [file], { env: { TZ: zone } }).exit).toBe(
      0,
    );
    return file;
  });
  expect(fs.readFileSync(first).equals(fs.readFileSync(second))).toBe(true);

  const unpacked = path.join(folder, "unpacked");
  execFileSync("unzip", ["-q", first, "-d", unpacked]);
  const expected = Object.entries(filesIn(skill)).filter(
    ([file]) => !/(?:^|\/)(?:\.|__pycache__\/)/.test(file),
  );
  expect(filesIn(unpacked)).toEqual(Object.fromEntries(expected));
  expect(fs.readdirSync(unpacked)).toEqual(["zeiteisen-generator"]);
});
