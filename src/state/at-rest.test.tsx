import { type JSX } from "@solidjs/web";
import { render, screen } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { afterEach, expect, test } from "vitest";

import { toast } from "~/lib/ohmtools/toasts";
import { isAtRest } from "./at-rest";
import { UPDATE } from "./undo-holds-rest";

afterEach(() => {
  toast.dismiss();
  flush();
});

test("an “Undo” on offer keeps the page as it is, until it is gone", () => {
  expect(isAtRest()).toBe(true);
  const id = toast("Gelöscht", { action: { label: "Rückgängig" } });
  flush();
  expect(isAtRest()).toBe(false);
  toast.dismiss(id);
  flush();
  expect(isAtRest()).toBe(true);
});

test("what only says something, or offers the new version itself, holds nothing back", () => {
  toast("Gespeichert");
  toast("Neue Version", { id: UPDATE, action: { label: "Neu laden" } });
  flush();
  expect(isAtRest()).toBe(true);
});

test.each<[string, () => JSX.Element, boolean]>([
  ["a field", () => <input aria-label="here" />, false],
  ["a text area", () => <textarea aria-label="here" />, false],
  ["a box to tick", () => <input type="checkbox" aria-label="here" />, true],
  ["a button", () => <button type="button" aria-label="here" />, true],
])("with the focus in %s", (_, part, expected) => {
  render(part);
  screen.getByLabelText("here").focus();
  expect(isAtRest()).toBe(expected);
});

test.each(["dialog", "alertdialog", "menu", "listbox"] as const)(
  "an open %s holds it back",
  (role) => {
    render(() => <div role={role} />);
    expect(isAtRest()).toBe(false);
  },
);
