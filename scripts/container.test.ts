import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

import { temporaryFolder, writeFiles } from "./testing";

const read = (file: string) =>
  fs.readFileSync(path.resolve(import.meta.dirname, "..", file), "utf8");
const CONFIG = "static-web-server.toml";

/** The step of the image build that puts the names of the real files into the server's rule */
function build(config: string) {
  const folder = temporaryFolder();
  writeFiles(folder, {
    "dist/client/assets/app-1a2b.js": "",
    "dist/client/assets/app-3c4d.css": "",
    [CONFIG]: config,
  });
  const [, step] = /^RUN (assets=(?:.*\\\n)*.*)$/m.exec(read("Containerfile"))!;
  const { status } = spawnSync("sh", ["-c", step], { cwd: folder });
  return {
    isDone: status === 0,
    config: fs.readFileSync(path.join(folder, CONFIG), "utf8"),
  };
}

it("only files that exist are kept for a year: a missing one may be there tomorrow", () => {
  const { isDone, config } = build(read(CONFIG));
  expect(isDone).toBe(true);
  const [rule] = config
    .split("[[advanced.headers]]")
    .filter((rule) => rule.includes("immutable"));
  expect(rule).toContain('source = "/assets/{app-1a2b.js,app-3c4d.css}"');
});

it("no image is built with a rule that was not found", () => {
  const config = read(CONFIG).replace('"/assets/**"', '"/files/**"');
  expect(build(config).isDone).toBe(false);
});
