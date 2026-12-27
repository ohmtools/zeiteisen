import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

import { temporaryFolder } from "./testing";

const root = path.resolve(import.meta.dirname, "..");

/** A repository with the project's hook and one commit, at version 1.0.0 */
function repository() {
  const folder = temporaryFolder();
  const git = (...args: string[]) => {
    const { status, stdout } = spawnSync("git", args, {
      cwd: folder,
      encoding: "utf8",
      env: {
        PATH: process.env.PATH,
        HOME: folder,
        GIT_CONFIG_NOSYSTEM: "1",
        GIT_AUTHOR_NAME: "test",
        GIT_AUTHOR_EMAIL: "test@example.org",
        GIT_COMMITTER_NAME: "test",
        GIT_COMMITTER_EMAIL: "test@example.org",
      },
    });
    return { isDone: status === 0, said: stdout.trimEnd() };
  };
  const write = (file: string, text: string) => {
    fs.writeFileSync(path.join(folder, file), text);
    git("add", file);
  };
  git("init", "-q");
  write("package.json", '{\n  "version": "1.0.0"\n}\n');
  git("commit", "-qm", "first");
  fs.cpSync(path.join(root, ".githooks"), path.join(folder, ".git/hooks"), {
    recursive: true,
  });
  fs.mkdirSync(path.join(folder, "scripts"));
  fs.copyFileSync(
    path.join(root, "scripts/bump-version.mjs"),
    path.join(folder, "scripts/bump-version.mjs"),
  );
  git("add", "scripts");
  const version = (from: string) =>
    JSON.parse(git("show", `${from}:package.json`).said).version;
  const commit = (file: string) => {
    write(file, file);
    git("commit", "-qm", file);
    return version("HEAD");
  };
  return { git, write, version, commit };
}

const changed = "--untracked-files=no";

it("each commit raises the version, amending it does not", () => {
  const { git, write, version, commit } = repository();
  expect(commit("a")).toBe("1.0.1");
  expect(commit("b")).toBe("1.0.2");
  write("b", "better");
  git("commit", "-q", "--amend", "--no-edit");
  expect(version("HEAD")).toBe("1.0.2");
  expect(git("status", "--short", changed).said).toBe("");
});

it("a commit of named paths leaves nothing behind", () => {
  const { git, write, version, commit } = repository();
  commit("a");
  write("a", "better");
  write("other", "other");
  git("commit", "-qm", "only a", "--", "a");
  expect(version("HEAD")).toBe("1.0.2");
  expect(git("status", "--short", changed).said).toBe("A  other");
});

it("a commit that git refuses as empty raises nothing, an empty one that is wanted does", () => {
  const { git, version, commit } = repository();
  commit("a");
  expect(git("commit", "-qm", "nothing").isDone).toBe(false);
  expect(git("status", "--short", changed).said).toBe("");
  expect(git("commit", "-qm", "nothing", "--", "a").isDone).toBe(false);
  expect(git("status", "--short", changed).said).toBe("");
  expect(git("commit", "-qm", "empty", "--allow-empty").isDone).toBe(true);
  expect(version("HEAD")).toBe("1.0.2");
});

it("after a revert the next version is one that no commit had", () => {
  const { git, version, commit } = repository();
  commit("a");
  commit("b");
  git("revert", "--no-edit", "HEAD");
  expect(version("HEAD")).toBe("1.0.1");
  expect(commit("c")).toBe("1.0.3");
});

it("a merge gets a version that neither side had, whichever is kept", () => {
  for (const side of ["--ours", "--theirs"]) {
    const { git, version, commit } = repository();
    commit("a");
    git("branch", "other");
    commit("b");
    git("switch", "-q", "other");
    for (const file of ["c", "d", "e"]) commit(file);
    expect(version("other")).toBe("1.0.4");
    git("switch", "-q", "-");
    expect(git("merge", "-q", "other").isDone, "both raised it").toBe(false);
    git("checkout", side, "package.json");
    git("add", "package.json");
    expect(git("commit", "-qm", "merge").isDone).toBe(true);
    expect(version("HEAD"), side).toBe("1.0.5");
  }
});

it("a merge counts the version that a merge before it has given", () => {
  const { git, version, commit } = repository();
  commit("base");
  const [first, second, third] = ["first", "second", "third"];
  for (const branch of [first, second, third]) git("branch", branch);
  const mergeOf = (branch: string) => {
    expect(git("merge", "-q", branch).isDone).toBe(false);
    git("checkout", "--ours", "package.json");
    git("add", "package.json");
    git("commit", "-qm", "merge");
    return version("HEAD");
  };
  git("switch", "-q", first);
  commit("a");
  commit("b");
  git("switch", "-q", second);
  commit("c");
  expect(mergeOf(first)).toBe("1.0.4");
  git("switch", "-q", third);
  commit("d");
  expect(mergeOf(second)).toBe("1.0.5");
});

it("a merge that git makes by itself gets a version of its own, too", () => {
  const { git, version, commit } = repository();
  commit("base");
  git("branch", "other");
  const ours = commit("a");
  git("switch", "-q", "other");
  expect(commit("b"), "no conflict").toBe(ours);
  git("switch", "-q", "-");
  expect(git("merge", "-m", "both", "other").isDone).toBe(true);
  expect(version("HEAD")).toBe("1.0.3");
  expect(git("show", "-s", "--format=%s", "HEAD").said).toBe("both");
  expect(git("show", "-s", "--format=%s", "HEAD^1", "HEAD^2").said).toBe(
    "a\nb",
  );
  expect(git("status", "--short", changed).said).toBe("");

  git("switch", "-q", "-c", "ahead");
  expect(commit("c")).toBe("1.0.4");
  git("switch", "-q", "-");
  expect(git("merge", "--no-ff", "--no-edit", "ahead").isDone).toBe(true);
  expect(version("HEAD")).toBe("1.0.5");
});

it("a merge without a commit of its own changes no version", () => {
  const { git, version, commit } = repository();
  commit("a");
  git("switch", "-q", "-c", "ahead");
  commit("b");
  git("switch", "-q", "-");
  git("merge", "-q", "--squash", "ahead");
  expect(version("HEAD")).toBe("1.0.1");
  git("reset", "-q", "--hard");
  git("merge", "-q", "ahead");
  expect(version("HEAD")).toBe("1.0.2");
  expect(git("rev-parse", "HEAD").said).toBe(git("rev-parse", "ahead").said);
});
