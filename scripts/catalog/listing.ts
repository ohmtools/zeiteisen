import fs from "node:fs";
import path from "node:path";

import * as v from "valibot";

import type { CatalogFile, CatalogIndex, FileKind } from "~/lib/model/catalog";
import { type DegreeProgram, ModulesSchema } from "~/lib/model/degree-programs";
import { hashOf, hashOfFile } from "~/lib/model/hash";
import { type Lesson, LessonSchema } from "~/lib/model/lesson";
import { LocationsSchema } from "~/lib/model/locations";
import { SemesterSchema } from "~/lib/model/semester";
import { moduleOf } from "~/lib/modules";
import texts from "~/lib/texts/model.json";
import { createReader, type Found, type Say } from "./files";
import { problemsOf, sameButForCase } from "./names";

type Checked<T> = { value: T } | { problem: string };

/** The first thing that is wrong, such as `0.kind: …` */
function checked<T>(
  schema: v.GenericSchema<unknown, T>,
  json: unknown,
): Checked<T> {
  const { success, output, issues } = v.safeParse(schema, json);
  if (success) return { value: output };
  const [issue] = issues;
  const { message } = issue;
  const words = message in texts ? texts[message as "missing"].en : message;
  const place = v.getDotPath(issue);
  return { problem: place ? `${place}: ${words}` : words };
}

/** The index of a catalog's folder. `undefined`: something is wrong that the app could not live with. */
export function listed(folder: string, say: Say): CatalogIndex | undefined {
  const reader = createReader(folder, say);
  const misplaced = reader.foldersIn("degrees");
  for (const path of misplaced)
    say(`error: ${path}/: degrees/ must not have subdirectories`);
  if (misplaced.length) return;

  const files: CatalogFile[] = [];

  const list = (kind: FileKind, { path, modified }: Found, hash: string) =>
    void files.push({ path, kind, hash, modified });

  /** Listed even if its form is wrong: a later app may be able to read it. */
  function small<T>(
    kind: FileKind,
    path: string,
    schema: v.GenericSchema<unknown, T>,
    entries?: string,
  ): T | undefined {
    const found = reader.read(path);
    if (!found) return;
    const hash = hashOfFile(found.json);
    if (hash === undefined) {
      say(`skipped ${path}: nested too deep, or names a "constructor"`);
      return;
    }
    list(kind, found, hash);
    const form = checked(schema, found.json);
    if ("problem" in form) {
      say(`warning: ${path} does not match the format (${form.problem})`);
      return;
    }
    if (entries && Array.isArray(form.value) && !form.value.length)
      say(`warning: ${path} lists no ${entries}`);
    return form.value;
  }

  if (reader.kindOf("locations.json"))
    small("locations", "locations.json", LocationsSchema, "locations");
  if (reader.kindOf("dates.json")) small("dates", "dates.json", SemesterSchema);

  /** By their paths; without modules those that were skipped or are broken */
  const programs = new Map<string, DegreeProgram["modules"] | undefined>();
  if (reader.kindOf("degrees"))
    for (const path of reader.pathsIn("degrees")) {
      const kind = reader.kindOf(path);
      if (!path.endsWith(".degree")) {
        if (kind) say(`skipped ${path}: not .degree`);
      } else
        programs.set(
          path,
          kind && small("degrees", path, ModulesSchema, "subjects"),
        );
    }

  function unknownIn(lessons: Lesson[]) {
    const problems = lessons.flatMap(({ name, degreeProgram }) => {
      if (degreeProgram === undefined) return [];
      const file = `degrees/${degreeProgram}.degree`;
      if (!programs.has(file))
        return [`names degreeProgram ${degreeProgram}, which is no ${file}`];
      const modules = programs.get(file);
      if (!modules)
        return [
          `names degreeProgram ${degreeProgram}, but ${file} was skipped or is broken (see above)`,
        ];
      const program = { name: degreeProgram, modules };
      return moduleOf({ name, degreeProgram }, [program])
        ? []
        : [`subject ${name} is not in ${file}`];
    });
    return new Set(problems);
  }

  function timetable(path: string) {
    const found = reader.read(path);
    if (!found) return;
    const form = checked<Lesson[]>(v.array(LessonSchema), found.json);
    if ("problem" in form) {
      say(`skipped ${path}: not a timetable the app reads (${form.problem})`);
      return;
    }
    list("timetables", found, hashOf(form.value));
    for (const problem of unknownIn(form.value))
      say(`warning: ${path}: ${problem}`);
  }

  function timetablesIn(folder: string): string[] {
    return reader.pathsIn(folder).flatMap((path) => {
      const kind = reader.kindOf(path);
      if (kind === "folder") return timetablesIn(path);
      if (kind && !/\.(?:json|timetable)$/.test(path)) {
        say(`skipped ${path}: not .json or .timetable`);
        return [];
      }
      return kind ? [path] : [];
    });
  }
  if (reader.kindOf("timetables"))
    for (const path of timetablesIn("timetables").sort()) timetable(path);

  const paths = files.map(({ path }) => path);
  for (const problem of [
    ...paths.flatMap(problemsOf),
    ...sameButForCase(paths),
  ])
    say(`warning: ${problem}`);
  return { version: 1, generated: new Date().toISOString(), files };
}

export const textOf = (index: CatalogIndex) =>
  `${JSON.stringify(index, null, 2)}\n`;

export const isFolder = (folder: string) =>
  fs.statSync(folder, { throwIfNoEntry: false })?.isDirectory() ?? false;

/** `undefined`: nothing was written, and why was said. */
export function writeIndex(folder: string, say: Say) {
  if (!isFolder(folder)) return void say(`error: ${folder} is no folder`);
  const index = listed(folder, say);
  if (!index) return void say("index.json not written");
  const file = path.join(folder, "index.json");
  fs.writeFileSync(file, textOf(index));
  say(`wrote ${file} (${index.files.length} files)`);
  return index;
}
