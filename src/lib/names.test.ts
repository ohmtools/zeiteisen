import { expect, test } from "vitest";
import { nameProblemText, withCleanNames } from "@/lib/names";

test("an empty name gets no words: the dialogs disable their button instead", () => {
  expect(nameProblemText("")).toBeNull();
  expect(nameProblemText("a:b")).not.toBeNull();
});

test("repaired names stay unique, valid ones untouched", () => {
  const valid = { name: "a-b" };
  const clean = withCleanNames([valid, { name: "a:b" }]);
  expect(clean[0]).toBe(valid);
  expect(clean[1].name).toBe("a-b 2");
});
