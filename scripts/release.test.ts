import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { temporaryFolder, writeFiles } from "./testing";

// The shell scripts of `.github/workflows/release.yml`, with a `gh` that only writes down what it is told.

const workflow = fs.readFileSync(
  path.resolve(import.meta.dirname, "../.github/workflows/release.yml"),
  "utf8",
);

/** What a step runs, by its name */
function scriptOf(step: string) {
  const [, rest] = workflow.split(`- name: ${step}\n`);
  const lines = rest.split("\n");
  const from = lines.findIndex((line) => line.trim() === "run: |") + 1;
  const [indent] = /^ */.exec(lines[from])!;
  const length = lines
    .slice(from)
    .findIndex((line) => line && !line.startsWith(indent));
  return lines
    .slice(from, length < 0 ? undefined : from + length)
    .map((line) => line.slice(indent.length))
    .join("\n");
}

function runner({ version = "1.0.0", releases = [] as string[] } = {}) {
  const folder = temporaryFolder();
  const inFolder = (...below: string[]) => path.join(folder, ...below);
  writeFiles(folder, {
    "bin/gh": `#!/bin/sh
printf '%s\\n' "$*" >> "${inFolder("told")}"
case "$*" in
  "release view"*--json*) echo "https://github.com/o/r/releases/tag/$3" ;;
  "release view"*) grep -qx "$3" "${inFolder("releases")}" ;;
esac
`,
    releases: releases.map((tag) => `${tag}\n`).join(""),
    told: "",
    output: "",
    summary: "",
    "repo/package.json": `${JSON.stringify({ name: "a", version }, null, 2)}\n`,
  });
  fs.chmodSync(inFolder("bin/gh"), 0o755);
  const run = (script: string, given: Record<string, string> = {}) => {
    const { status, stdout } = spawnSync("bash", ["-e", "-c", script], {
      cwd: inFolder("repo"),
      encoding: "utf8",
      env: {
        PATH: `${inFolder("bin")}:${process.env.PATH}`,
        HOME: folder,
        GITHUB_REF: "refs/heads/main",
        GITHUB_REPOSITORY: "o/r",
        GITHUB_OUTPUT: inFolder("output"),
        GITHUB_STEP_SUMMARY: inFolder("summary"),
        ...given,
      },
    });
    const read = (file: string) => fs.readFileSync(inFolder(file), "utf8");
    return {
      isDone: status === 0,
      said: stdout,
      told: read("told").split("\n").filter(Boolean),
      output: read("output").trim(),
      summary: read("summary"),
    };
  };
  return { run };
}

const COMMIT =
  "git -c user.name=t -c user.email=t@example.org commit -q --allow-empty -m";

describe("the version that is released", () => {
  const setVersion = scriptOf("Set the version");

  /** `tag`: the version there is has one, on this commit or on the one before */
  function release(options: {
    version: string;
    bump?: string;
    tag?: "here" | "before";
    releases?: string[];
    ref?: string;
  }) {
    const { version, bump = "current", tag, releases, ref } = options;
    const { run } = runner({ version, releases });
    const tagged = `git tag v${version}`;
    const { isDone } = run(`git init -q -b main .
git add .
${COMMIT} one
${tag === "before" ? tagged : ""}
${COMMIT} two
${tag === "here" ? tagged : ""}
git remote add origin .`);
    expect(isDone).toBe(true);
    const done = run(setVersion, {
      BUMP: bump,
      ...(ref && { GITHUB_REF: ref }),
    });
    return done.isDone ? done.output : done.said.trim();
  }

  it("is the one in package.json as long as it has no tag", () => {
    expect(release({ version: "1.3.0" })).toBe("tag=v1.3.0");
    expect(release({ version: "1.3.0-rc.1" })).toBe("tag=v1.3.0-rc.1");
  });

  it("else the next one, after a pre-release the next pre-release", () => {
    expect(release({ version: "1.3.0", tag: "before" })).toBe("tag=v1.3.1");
    expect(release({ version: "1.3.0-rc.1", tag: "before" })).toBe(
      "tag=v1.3.0-rc.2",
    );
  });

  it("is the finished one only if that is asked for", () => {
    const version = "1.3.0-rc.1";
    expect(release({ version, tag: "before", bump: "patch" })).toBe(
      "tag=v1.3.0",
    );
    expect(release({ version: "1.3.0", bump: "minor" })).toBe("tag=v1.4.0");
  });

  it("goes on with a run that broke off, not with a release that is there", () => {
    const given = { version: "1.3.0", tag: "here" } as const;
    expect(release(given)).toBe("tag=v1.3.0");
    expect(release({ ...given, releases: ["v1.3.0"] })).toMatch(
      /has a release or a draft already/,
    );
  });

  it("comes from main only", () => {
    expect(release({ version: "1.3.0", ref: "refs/heads/other" })).toMatch(
      /from main only/,
    );
  });
});

it("no image of a pre-release is called the latest", () => {
  expect(workflow).toContain(
    "latest=${{ !contains(needs.assets.outputs.tag, '-') }}",
  );
});

describe("the description of a release", () => {
  const publish = scriptOf(
    "Publish the release or link its draft, now that ZIP and image exist",
  );
  const EDIT = "https://github.com/o/r/releases/edit/v1.3.0";
  const publishWith = (NOTES: string) =>
    runner().run(publish, { TAG: "v1.3.0", NOTES });
  const isPublished = ({ told }: { told: string[] }) =>
    told.some((line) => line.includes("--draft=false"));

  it("of several lines is published", () => {
    const done = publishWith("# New\n\n- a");
    expect(done.isDone).toBe(true);
    expect(isPublished(done)).toBe(true);
    expect(done.summary).toContain("v1.3.0 is published");
  });

  it.each([
    ["of one line, which the form makes of several,", "# New - a"],
    ["that is missing", ""],
  ])("%s stays a draft, linked to be written", (_, notes) => {
    const done = publishWith(notes);
    expect(done.isDone).toBe(true);
    expect(isPublished(done)).toBe(false);
    expect(done.summary).toContain(EDIT);
    expect(done.summary.includes("a single line")).toBe(notes !== "");
  });
});
