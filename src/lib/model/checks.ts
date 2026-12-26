import * as v from "valibot";

import { isDay } from "~/lib/days";

// A check that fails gives a word as its message; `lib/files/problems.ts` says it to people.

/** An object: `v.object` takes a list for one, too. */
export const record = <const Entries extends v.ObjectEntries>(
  entries: Entries,
) =>
  v.pipe(
    v.custom<object>((value) => !Array.isArray(value), "object"),
    v.object(entries),
  );

export const filledText = v.pipe(v.string(), v.nonEmpty());

/** 8.0 is one, 8.5 has the wrong type. */
export const wholeNumber = v.custom<number>(Number.isInteger, "integer");

export const numberFromZero = v.pipe(
  v.custom<number>(Number.isFinite, "number"),
  v.minValue(0),
);

export const day = v.pipe(v.string(), v.check(isDay, "wrongDate"));

export const both = record({ de: filledText, en: filledText });

function isAddress(text: string) {
  try {
    return /^https?:\/\//i.test(text) && Boolean(new URL(text));
  } catch {
    return false;
  }
}

/** Kept as written, but for what a browser leaves out */
export const address = v.pipe(
  v.string(),
  v.transform((text) => text.trim().replace(/[\n\r\t]/g, "")),
  v.check(isAddress, "wrongAddress"),
);

/** `undefined`: it is not of this form. */
export function read<T>(
  schema: v.GenericSchema<unknown, T>,
  value: unknown,
): T | undefined {
  const { success, output } = v.safeParse(schema, value);
  return success ? output : undefined;
}

/** The value a JSON text holds, `undefined` if it is none */
export function parsed(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
