// Every commit raises the patch version, so the one `Brand` shows tells deploys
// apart (user decision).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const FILES = ["package.json", "package-lock.json"];

function git(args, { input, env } = {}) {
  return execFileSync("git", args, {
    encoding: "utf8",
    maxBuffer: Infinity,
    input,
    env: { ...process.env, ...env },
    stdio: ["pipe", "pipe", "ignore"],
  }).trimEnd();
}

function tryGit(args, options) {
  try {
    return git(args, options);
  } catch {
    return null;
  }
}

function versionOf(text) {
  try {
    return JSON.parse(text).version ?? null;
  } catch {
    return null;
  }
}

// npm writes both files exactly like this, so only the version lines change.
function withVersion(text, version) {
  const json = JSON.parse(text);
  json.version = version;
  if (json.packages?.[""]) json.packages[""].version = version;
  return JSON.stringify(json, null, 2) + "\n";
}

// `null` for a pre-release: it is never compared, a change from or to one is kept.
function parse(version) {
  const parts = /^(\d+)\.(\d+)\.(\d+)$/.exec(version ?? "");
  return parts && parts.slice(1).map(Number);
}

function compare(a, b) {
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

// From the whole history: a clean `git revert` runs no pre-commit hook and
// brings an old version back, and no number may be given out twice.
function highestUpTo(old, base) {
  const log = ["log", "-m", "-p", "-U0", "--format=", "--no-color", "--no-ext-diff"];
  const diffs = git([...log, base, "--", "package.json"]);
  const added = [...diffs.matchAll(/^\+  "version": "(.*)"/gm)].map((match) => parse(match[1]));
  return [old, ...added.filter(Boolean)].sort(compare).at(-1);
}

// The hook `exec`s node, so the parent process is `git commit` itself.
function parentArgs() {
  try {
    return fs.readFileSync(`/proc/${process.ppid}/cmdline`, "utf8").split("\0");
  } catch {
    try {
      const ps = ["-o", "args=", "-p", String(process.ppid)];
      return execFileSync("ps", ps, { encoding: "utf8" }).trim().split(/\s+/);
    } catch {
      return [];
    }
  }
}

// `git commit <paths>` commits from a temporary `next-index-*.lock` and keeps
// `index.lock` as the real index afterwards: without the version there, too,
// it would be one behind HEAD.
function indexes() {
  const current = process.env.GIT_INDEX_FILE;
  if (!current || !path.basename(current).startsWith("next-index-")) return [undefined];
  return [current, path.join(git(["rev-parse", "--absolute-git-dir"]), "index.lock")];
}

// The index alone: unstaged edits of the file stay unstaged.
function setStaged(file, version, index) {
  const env = index ? { GIT_INDEX_FILE: index } : undefined;
  const entry = tryGit(["ls-files", "-s", "--", file], { env });
  if (!entry) return;
  const text = git(["show", `:${file}`], { env });
  if (versionOf(text) === version) return;
  const blob = git(["hash-object", "-w", "--stdin"], { input: withVersion(text, version) });
  git(["update-index", "--cacheinfo", `${entry.split(" ")[0]},${blob},${file}`], { env });
}

if (process.env.SKIP_VERSION_BUMP) process.exit(0);

const args = parentArgs();
// Against HEAD every `--amend` would raise it again.
const base = args.includes("--amend") ? "HEAD~1" : "HEAD";
const before = tryGit(["show", `${base}:package.json`]);
if (before === null) process.exit(0);
// With nothing staged git refuses the commit, but only after this hook.
const mayRefuse = base === "HEAD" && !args.includes("--allow-empty");
if (mayRefuse && tryGit(["diff", "--cached", "--quiet", "HEAD"]) !== null) process.exit(0);

const old = versionOf(before);
const staged = versionOf(git(["show", ":package.json"]));
const oldParts = parse(old);
const stagedParts = parse(staged);
// `git revert -n` and `--continue` stage the old version: it only ever goes up.
const lowered = oldParts && stagedParts && compare(stagedParts, oldParts) < 0;
let target = staged;
if (staged === old || lowered) {
  if (!oldParts) {
    console.warn(`bump-version: "${old}" is not major.minor.patch, left alone.`);
    process.exit(0);
  }
  const [major, minor, patch] = highestUpTo(oldParts, base);
  target = `${major}.${minor}.${patch + 1}`;
}

for (const file of FILES) {
  const was = versionOf(tryGit(["show", `:${file}`]) ?? "");
  if (was === null || was === target) continue;
  for (const index of indexes()) setStaged(file, target, index);

  const work = fs.readFileSync(file, "utf8");
  if (versionOf(work) === was) fs.writeFileSync(file, withVersion(work, target));
  else console.warn(`bump-version: ${file} has an unstaged version change, left alone.`);
}

if (target !== staged) console.log(`bump-version: ${old} -> ${target}`);
