import { expect, it } from "vitest";
import { matchesSuggestion } from "@/lib/suggest";

it("finds a suggestion by its value or its hint, whatever the case", () => {
  const item = { value: "MA3", hint: "Mathematik 3" };
  expect(matchesSuggestion(item, " ma")).toBe(true);
  expect(matchesSuggestion(item, "matik")).toBe(true);
  expect(matchesSuggestion(item, "phy")).toBe(false);
  expect(matchesSuggestion({ value: "MA3" }, "mathe")).toBe(false);
});

it("offers all of them as long as nothing is typed", () => {
  expect(matchesSuggestion({ value: "MA3" }, " ")).toBe(true);
});
