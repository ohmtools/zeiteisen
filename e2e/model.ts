import type { BrowserContext } from "@playwright/test";

import { reference as readReference } from "../test/reference";
import { type App, expect } from "./app";
import { answer } from "./data-tools";

/** The cases of `test/reference/model-<name>.json`, by their names */
export function reference<Given, Expected>(name: string) {
  const { cases } = readReference<Given, Expected>(`model-${name}`);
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
) => answer(context, (path) => (path === "index.json" ? index : files[path]));

/** What is stored under a key becomes this text, to the byte. */
export const expectStored = (app: App, key: string, text: string | null) =>
  expect.poll(() => app.stored(key)).toBe(text);
