import { expect, test } from "vitest";

import reference from "../../test/reference/start-language.json";
import { textIn } from "./language";
import { languageOf } from "./ohmtools/language";

const LINKS = {
  de: { one: "{{ count }} Link", other: "{{ count }} Links von {{ name }}" },
  en: { one: "{{ count }} link", other: "{{ count }} links of {{ name }}" },
};

test("one and many are said differently", () => {
  expect(textIn("de", LINKS, { count: 1, name: "A" })).toBe("1 Link");
  expect(textIn("de", LINKS, { count: 0, name: "A" })).toBe("0 Links von A");
  expect(textIn("en", LINKS, { count: 2, name: "A" })).toBe("2 links of A");
});

test("a value stands in the text as it is", () => {
  const text = { de: "{{ a }} und {{ b }}", en: "" };
  expect(textIn("de", text, { a: "$&$1{{ b }}", b: "B" })).toBe(
    "$&$1{{ b }} und B",
  );
});

test.each(reference.cases)(
  "the language shown: $name",
  ({ given, expected }) => {
    expect(languageOf(given.stored, given.languages)).toBe(expected);
  },
);
