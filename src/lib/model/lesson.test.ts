import { describe, expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { sameLesson } from "./lesson";
import { lessonIn } from "./stored.testing";

describe("the same lesson", () => {
  it.each(reference<[unknown, unknown], boolean>("model-same-class").cases)(
    "$name",
    ({ given: [a, b], expected }) =>
      expect(sameLesson(lessonIn(a), lessonIn(b))).toBe(expected),
  );
});
