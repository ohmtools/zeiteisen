import { readFileSync } from "node:fs";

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

it("the server lets the app ask every kind of address that may be typed", () => {
  const config = readFileSync("static-web-server.toml", "utf8");
  const [, asked = ""] =
    /^Content-Security-Policy = .*connect-src ([^;]*)/m.exec(config) ?? [];
  expect(asked.split(" ")).toEqual(
    expect.arrayContaining([
      "https:",
      "http://localhost:*",
      "http://127.0.0.1:*",
    ]),
  );
});

it("the app's own address is no own catalog, with or without its last /", () => {
  const ofApp = "https://plan.example.org/catalog/";
  for (const address of [ofApp, "https://plan.example.org/catalog", null])
    expect(ownAddress(address, ofApp)).toBeNull();
  expect(ownAddress("https://plan.example.org/", ofApp)).toBe(
    "https://plan.example.org/",
  );
});
