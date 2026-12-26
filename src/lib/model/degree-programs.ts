import * as v from "valibot";

import type { Both } from "~/lib/language";
import { both, filledText, numberFromZero, record } from "./checks";
import { wrongWith } from "./names";

/** What a degree program knows about a subject: lessons of its `code` belong to it. */
export interface Module {
  name: Both;
  /** Hours a week */
  sws: { lecture: number; exercise: number; laboratory: number };
  /** Credits */
  lp?: number;
  code: string;
  description: Both;
  /** The exam */
  test: Both;
}

export interface DegreeProgram {
  /** Lessons name it by this, `B-EI`. */
  name: string;
  modules: Module[];
}

/** [format] What a `.degree` file holds */
export const ModulesSchema: v.GenericSchema<unknown, Module[]> = v.pipe(
  record({
    subjects: v.optional(
      v.array(
        record({
          name: both,
          sws: record({
            lecture: numberFromZero,
            exercise: numberFromZero,
            laboratory: numberFromZero,
          }),
          lp: v.optional(numberFromZero),
          code: filledText,
          description: both,
          test: both,
        }),
      ),
      () => [],
    ),
  }),
  v.transform(({ subjects }) => subjects),
);

export const storedModules = (modules: Module[]) => ({ subjects: modules });

/** [format] The user's own: names that could be typed, each spelling once */
export const DegreeProgramsSchema: v.GenericSchema<unknown, DegreeProgram[]> =
  v.pipe(
    v.array(
      v.pipe(
        record({
          name: v.pipe(
            v.string(),
            v.check((name) => !wrongWith(name)),
          ),
          data: ModulesSchema,
        }),
        v.transform(({ name, data }): DegreeProgram => ({
          name,
          modules: data,
        })),
      ),
    ),
    v.check(
      (programs) =>
        new Set(programs.map(({ name }) => name)).size === programs.length,
    ),
  );

export const storedDegreePrograms = (programs: DegreeProgram[]) =>
  programs.map(({ name, modules }) => ({ name, data: storedModules(modules) }));
