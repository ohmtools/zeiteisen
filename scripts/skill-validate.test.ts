import { spawnSync } from "node:child_process";
import path from "node:path";
import { expect, it } from "vitest";

import { temporaryFolder, writeFiles } from "./testing";

const SCRIPT = path.resolve(
  import.meta.dirname,
  "../skill/zeiteisen-generator/scripts/validate.py",
);

const both = { de: "Text", en: "Text" };
const SUBJECTS = {
  subjects: [
    {
      code: "MOD1",
      name: both,
      sws: { lecture: 4, exercise: 0, laboratory: 0 },
      description: both,
      test: both,
    },
  ],
};

/** Whether the skill's check lets a file of a degree program through */
function isValid(
  name: string,
  { list, args = [] }: { list?: object; args?: string[] } = {},
) {
  const folder = temporaryFolder();
  writeFiles(folder, {
    [name]: JSON.stringify(SUBJECTS),
    "list.json": JSON.stringify(list ?? {}),
    // Stands in for the package: the file keeps to the schema, the rest is the script's own.
    "packages/jsonschema.py": `class Draft202012Validator:
    FORMAT_CHECKER = None
    def __init__(self, *args, **options): pass
    def iter_errors(self, data): return []
    def is_valid(self, data): return True
class validators:
    validator_for = staticmethod(lambda schema: Draft202012Validator)
`,
  });
  const { status, stderr } = spawnSync(
    "python3",
    ["-B", SCRIPT, "degree", name, ...args],
    {
      cwd: folder,
      encoding: "utf8",
      env: { ...process.env, PYTHONPATH: path.join(folder, "packages") },
    },
  );
  expect(stderr).toBe("");
  return status === 0;
}

it("a degree program's file has to have a name that the app takes, without its ending, too", () => {
  expect(isValid("B-ABC.degree")).toBe(true);
  expect(isValid(`${"A".repeat(245)}.degree`)).toBe(true);
  for (const name of [
    "B-ABC..degree",
    "B-ABC .degree",
    ".degree",
    `${"A".repeat(246)}.degree`,
  ])
    expect(isValid(name), name).toBe(false);
});

it("no check against a list or a study plan passes that has read none", () => {
  const list = { entries: [{ code: "MOD1", de: "Text", types: ["SU"] }] };
  const plan = { source: "plan.pdf", modules: [{ id: "MOD1", lp: 5 }] };
  const checks = (flag: string, given: object) =>
    isValid("B-ABC.degree", { list: given, args: [flag, "list.json"] });
  expect(checks("--list", list)).toBe(true);
  expect(checks("--list", plan)).toBe(false);
  expect(checks("--plan", plan)).toBe(true);
  expect(checks("--plan", list)).toBe(false);
});
