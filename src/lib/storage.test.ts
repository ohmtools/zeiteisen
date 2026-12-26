import { describe, expect, it } from "vitest";

import { reference } from "../../test/reference";
import * as storage from "./storage";

const {
  ACTIVE,
  CATALOG,
  CATALOG_MODE,
  CATALOG_URL,
  DATES,
  DEGREES,
  IOS_HINT,
  LOCATIONS,
  NOTES,
  PROFILES,
  SOURCES,
} = storage;

/** By the names the reference values use */
const FORMS = {
  profiles: PROFILES,
  active: ACTIVE,
  dates: DATES,
  locations: LOCATIONS,
  degrees: DEGREES,
  sources: SOURCES,
  catalogMode: CATALOG_MODE,
  catalogUrl: CATALOG_URL,
  catalog: CATALOG,
  notes: NOTES,
} as Record<string, storage.Form<unknown>>;

const formOf = (key: string) =>
  Object.values(FORMS).find((form) => form.key === key)!;

/** What is read from a text, as it would be stored */
const stored = (form: storage.Form<unknown>, text: string | null) =>
  JSON.parse(form.write(form.read(text)));

describe("profiles", () => {
  it.each(reference<string | null, unknown>("model-storage-profiles").cases)(
    "$name",
    ({ given, expected }) =>
      expect(stored(FORMS.profiles, given)).toStrictEqual(expected),
  );
});

describe("the other keys", () => {
  it.each(
    reference<{ key: string; text: string | null }, unknown>("model-storage")
      .cases,
  )("$name", ({ given: { key, text }, expected }) => {
    if (key === IOS_HINT.key) expect(IOS_HINT.read(text)).toBe(expected);
    else expect(stored(formOf(key), text)).toStrictEqual(expected);
  });

  it("the hint for iOS is no JSON", () => {
    expect(IOS_HINT.write(true)).toBe("shown");
    expect(IOS_HINT.read(IOS_HINT.write(false))).toBe(false);
  });
});

describe("what older releases left", () => {
  it.each(
    reference<Record<string, string>, Record<string, unknown>>(
      "model-storage-old",
    ).cases,
  )("$name", ({ given, expected }) => {
    for (const [name, value] of Object.entries(expected)) {
      const form = FORMS[name];
      const text = given[form.key] ?? null;
      expect(stored(form, text), form.key).toStrictEqual(value);
      if (text !== null) expect(form.write(form.read(text))).toBe(text);
    }
  });
});

/** In the reference values fields stand as the test gave them; the app writes them in one order, as v2.3.0. */
describe("what is written", () => {
  it.each(
    reference<Record<string, unknown>, Record<string, string>>(
      "model-storage-written",
    ).cases,
  )("$name", ({ given, expected }) => {
    for (const [name, value] of Object.entries(given)) {
      if (name === "iosHintSeen") {
        expect(IOS_HINT.write(true)).toBe(expected[IOS_HINT.key]);
        continue;
      }
      const form = FORMS[name];
      const text = form.write(form.read(JSON.stringify(value)));
      expect(JSON.parse(text), form.key).toStrictEqual(
        JSON.parse(expected[form.key]),
      );
      expect(text).toBe(JSON.stringify(JSON.parse(text)));
    }
  });
});
