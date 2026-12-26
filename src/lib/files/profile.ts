import * as v from "valibot";

import { read, record } from "~/lib/model/checks";
import {
  allNumbered,
  nameInFile,
  numbered,
  repaired,
} from "~/lib/model/naming";
import {
  type Profile,
  sharedFields,
  type Timetable,
} from "~/lib/model/profile";
import { jsonIn } from "./reading";

const TimetablesSchema = v.array(
  v.pipe(
    record(sharedFields),
    v.transform(({ subjects, ...rest }): Timetable => ({
      ...rest,
      rejected: [],
      entries: subjects,
    })),
  ),
);

/**
 * The profile of a file, called like it and like none of `taken`. `undefined`: it holds none.
 * `nameless`: what a timetable is called of whose name nothing can be kept
 */
export function readProfile(
  file: string,
  text: string,
  taken: readonly string[],
  nameless: string,
): Profile | undefined {
  const timetables = read(TimetablesSchema, jsonIn(text));
  const name = repaired(nameInFile(file));
  if (!timetables || !name) return undefined;
  const names = allNumbered(
    timetables.map(({ name }) => repaired(name) || nameless),
  );
  return {
    name: numbered(name, taken),
    isLocked: false,
    timetables: timetables.map((timetable, i) => ({
      ...timetable,
      name: names[i],
    })),
  };
}
