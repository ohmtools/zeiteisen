import { expect, it } from "vitest";

import { reference } from "../../../test/reference";
import { addressOf, ownAddress, typedAddress } from "./addresses";

it.each(reference<string, string | null>("model-catalog-url").cases)(
  "typed: $name",
  ({ given, expected }) => expect(typedAddress(given) ?? null).toBe(expected),
);

it.each(
  reference<{ catalog: string; path: string }, string>("model-catalog-requests")
    .cases,
)("asked for: $name", ({ given: { catalog, path }, expected }) =>
  expect(addressOf(path, catalog)).toBe(expected),
);

it("the app's own address is no own catalog, with or without its last /", () => {
  const ofApp = "https://plan.example.org/catalog/";
  for (const address of [ofApp, "https://plan.example.org/catalog", null])
    expect(ownAddress(address, ofApp)).toBeNull();
  expect(ownAddress("https://plan.example.org/", ofApp)).toBe(
    "https://plan.example.org/",
  );
});
