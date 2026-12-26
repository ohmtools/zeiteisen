import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";

const workflow = fs.readFileSync(
  path.resolve(import.meta.dirname, "../.github/workflows/ci.yml"),
  "utf8",
);

/** The group in which the run of a push waits. Of those that wait in one group, GitHub cancels all but the last. */
function groupOf(github: Record<string, unknown>) {
  const [, group] = /^concurrency:\n(?: .*\n)*? {2}group: (.*)$/m.exec(
    workflow,
  )!;
  return group.replace(/\$\{\{(.*?)\}\}/g, (_, expression: string) =>
    String(new Function("github", `return ${expression}`)(github)),
  );
}

it("every push to main is checked, however fast they come", () => {
  const pushes = [1, 2, 3].map((number) => ({
    ref: "refs/heads/main",
    ref_name: "main",
    sha: `${number}`.repeat(40),
    run_id: number,
    run_number: number,
  }));
  expect(new Set(pushes.map(groupOf)).size).toBe(3);
  const onBranch = pushes.map((push) => ({ ...push, ref: "refs/heads/one" }));
  expect(new Set(onBranch.map(groupOf)).size).toBe(1);
});
