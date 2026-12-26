import * as v from "valibot";

import type { CatalogFile } from "~/lib/model/catalog";
import { read } from "~/lib/model/checks";
import { hashOf } from "~/lib/model/hash";
import { type Lesson, LessonSchema } from "~/lib/model/lesson";

/** The lessons of a file, if they can be read and are those that the index lists */
export function lessonsIn(json: unknown, { hash }: CatalogFile) {
  const lessons: Lesson[] | undefined = read(v.array(LessonSchema), json);
  return lessons && hashOf(lessons) === hash ? lessons : undefined;
}
