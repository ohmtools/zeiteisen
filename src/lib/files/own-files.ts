import * as v from "valibot";

import type { Both } from "~/lib/language";
import { type Module, ModulesSchema } from "~/lib/model/degree-programs";
import { type Lesson, LessonSchema } from "~/lib/model/lesson";
import { type Location, LocationsSchema } from "~/lib/model/locations";
import { nameInFile, repaired, type SayModel } from "~/lib/model/naming";
import { type Semester, SemesterSchema } from "~/lib/model/semester";
import { firstOf, type Reading, readJson, refused } from "./reading";

export interface TimetableFile {
  name: string;
  lessons: Lesson[];
}

/** `nameless`: what a timetable is called of whose name nothing can be kept */
export function readTimetable(
  file: string,
  text: string,
  nameless: string,
): Reading<TimetableFile> {
  const read = readJson(text, v.array(LessonSchema), "notATimetable");
  if ("refusal" in read) return read;
  const name = nameInFile(file);
  if (!name) return refused("fileNameEmpty");
  return { value: { name: repaired(name) || nameless, lessons: read.value } };
}

export const readSemester = (text: string): Reading<Semester> =>
  readJson(text, SemesterSchema, "notSemesterDates");

/** The titles of events that end before they begin: they are taken but show nowhere. */
export const backwardEvents = (
  { events }: Semester,
  language: keyof Both,
  say: SayModel,
) =>
  firstOf(
    events
      .filter(({ startDate, endDate }) => endDate && endDate < startDate)
      .map(({ title }) => title[language]),
    say,
  );

/** An empty list would hide all of the catalog's. */
const filled = <T>(
  read: Reading<T[]>,
  empty: Parameters<SayModel>[0],
): Reading<T[]> =>
  "value" in read && !read.value.length ? refused(empty) : read;

export const readLocations = (text: string): Reading<Location[]> =>
  filled(readJson(text, LocationsSchema, "notLocations"), "noLocationsInFile");

export const readModules = (text: string): Reading<Module[]> =>
  filled(
    readJson(text, ModulesSchema, "notADegreeProgram"),
    "noSubjectsInFile",
  );
