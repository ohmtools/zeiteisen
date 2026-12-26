import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { onTestFinished } from "vitest";

/** A folder that goes with the test */
export function temporaryFolder() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "zeiteisen-test-"));
  onTestFinished(() => fs.rmSync(folder, { recursive: true }));
  return folder;
}

/** Writes them below a folder, on the way the folders they stand in. */
export function writeFiles(folder: string, files: Record<string, string>) {
  for (const [below, text] of Object.entries(files)) {
    const file = path.join(folder, below);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  }
}

/** Runs a script as its line in `package.json` does, but elsewhere if told so. */
export function runScript(
  script: string,
  args: string[],
  options: { cwd?: string; env?: Record<string, string> } = {},
) {
  const { status, stdout, stderr } = spawnSync(
    "bun",
    [path.join(import.meta.dirname, script), ...args],
    {
      encoding: "utf8",
      cwd: options.cwd,
      env: { ...process.env, ...options.env },
    },
  );
  return { exit: status, stdout, said: stderr.split("\n").filter(Boolean) };
}
