import { expect, it } from "vitest";
import { brokenField, problemId } from "@/lib/brokenField";

it("ties a field to its message only while it is broken", () => {
  expect(brokenField("name", true)).toEqual({
    "aria-invalid": true,
    "aria-describedby": problemId("name"),
  });
  expect(brokenField("name", false)).toEqual({});
});
