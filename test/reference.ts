import { readFileSync } from "node:fs";

export interface Case<Given, Expected> {
  name: string;
  given: Given;
  expected: Expected;
}

/** A file of `test/reference/`: what it is about stands in its `about`. */
export const reference = <Given, Expected, Rest = unknown>(name: string) =>
  JSON.parse(readFileSync(`test/reference/${name}.json`, "utf8")) as {
    cases: (Case<Given, Expected> & Rest)[];
  } & Record<string, unknown>;
