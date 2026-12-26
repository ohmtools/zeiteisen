import { readFileSync } from "node:fs";

import type { BrowserContext } from "@playwright/test";

import { type App, expect } from "./app";

export type Case<Given, Expected> = {
  name: string;
  given: Given;
  expected: Expected;
};

/** The cases of `test/reference/model-<name>.json`, by their names */
export function reference<Given, Expected>(name: string) {
  const text = readFileSync(
    new URL(`../test/reference/model-${name}.json`, import.meta.url),
    "utf8",
  );
  const { cases } = JSON.parse(text) as { cases: Case<Given, Expected>[] };
  return (name: string) => {
    const found = cases.find((one) => one.name === name);
    if (!found) throw new Error(`no case "${name}"`);
    return found;
  };
}

/** A catalog that answers with exactly this, also with what no script would write */
export const serveRaw = (
  context: BrowserContext,
  index: unknown,
  files: Record<string, unknown> = {},
) =>
  context.route("**/catalog/**", (route) => {
    const { pathname } = new URL(route.request().url());
    const path = decodeURIComponent(pathname).replace(/^.*?\/catalog\//, "");
    const json = path === "index.json" ? index : files[path];
    return json === undefined
      ? route.fulfill({ status: 404 })
      : route.fulfill({ json });
  });

/** What is stored under a key becomes this text, to the byte. */
export const expectStored = (app: App, key: string, text: string | null) =>
  expect.poll(() => app.stored(key)).toBe(text);
