import * as v from "valibot";

import { parsed } from "~/lib/model/checks";
import type { SayModel } from "~/lib/model/naming";

type TextKey = Parameters<SayModel>[0];
type Values = Parameters<SayModel>[1];

/** What is wrong at one place of a file; `at` is `""` for all of it. */
interface Problem {
  at: string;
  key: TextKey;
  values?: Values;
}

/** Why a file is not taken */
export interface Refusal {
  key: TextKey;
  problems: Problem[];
}

export type Reading<T> = { value: T } | { refusal: Refusal };

export const refused = (key: TextKey, problems: Problem[] = []) => ({
  refusal: { key, problems },
});

type Issue = v.BaseIssue<unknown>;

/** `locations[0] ("Keßlerplatz").siteUrl` */
function placeOf({ path }: Issue) {
  let place = "";
  for (const { key, value } of path ?? [])
    if (typeof key === "number") {
      const { name, title } = Object(value);
      const called = [name, title].find(
        (text) => text && typeof text === "string",
      );
      place += `[${key}]${called ? ` ("${called}")` : ""}`;
    } else place += `${place && "."}${String(key)}`;
  return place;
}

function reasonOf(issue: Issue): Omit<Problem, "at"> {
  const { type, input, expected, requirement, message } = issue;
  if (input === undefined) return { key: "missing" };
  const options = [...(expected ?? "").matchAll(/"([^"]*)"/g)];
  if (options.length)
    return {
      key: "wrongOption",
      values: { options: options.map(([, option]) => option).join(", ") },
    };
  switch (type) {
    case "custom":
      return { key: "wrongType", values: { type: message } };
    case "variant":
      return { key: "wrongType", values: { type: "object" } };
    case "min_value":
      return { key: "numberTooSmall", values: { limit: Number(requirement) } };
    case "max_value":
      return { key: "numberTooLarge", values: { limit: Number(requirement) } };
    case "non_empty":
      return { key: "empty" };
    case "check":
      return { key: message as TextKey };
    default:
      return { key: "wrongType", values: { type } };
  }
}

/** The JSON of a file, which may begin with a byte order mark. `undefined`: it is none. */
export const jsonIn = (text: string) => parsed(text.replace(/^\uFEFF/, ""));

/** `otherForm`: what is said of a file that holds something else */
export function readJson<T>(
  text: string,
  schema: v.GenericSchema<unknown, T>,
  otherForm: TextKey,
): Reading<T> {
  const json = jsonIn(text);
  if (json === undefined) return refused("fileUnreadable");
  const { success, output, issues } = v.safeParse(schema, json);
  return success
    ? { value: output }
    : refused(
        otherForm,
        issues.map((issue) => ({ at: placeOf(issue), ...reasonOf(issue) })),
      );
}

const MOST_LINES = 5;

/** The first ones, and how many more there are */
export const firstOf = (lines: string[], say: SayModel) =>
  lines.length > MOST_LINES
    ? [
        ...lines.slice(0, MOST_LINES),
        say("andMoreProblems", { count: lines.length - MOST_LINES }),
      ]
    : lines;

/** Each problem as `place: reason` */
export const problemLines = ({ problems }: Refusal, say: SayModel) =>
  firstOf(
    problems.map(({ at, key, values }) =>
      [at, say(key, values)].filter(Boolean).join(": "),
    ),
    say,
  );

/** What a message says of a file that is not taken, `details` in its second line */
export const messageOfRefusal = (
  file: string,
  refusal: Refusal,
  say: SayModel,
) => ({
  text: `${file}: ${say(refusal.key)}`,
  details: problemLines(refusal, say).join(" · "),
});
