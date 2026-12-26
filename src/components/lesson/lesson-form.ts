import { type Accessor, createMemo, createSignal } from "solid-js";

import {
  checked,
  type Field,
  formOf,
  type LessonForm,
} from "~/lib/lesson/form";
import type { Lesson } from "~/lib/model/lesson";
import { MOST_GROUPS } from "~/lib/model/groups";
import classes from "~/lib/texts/classes.json";
import { textsOf } from "~/state/language";

const text = textsOf(classes);

/** What is typed for one class, from the opening of its form on */
export function createLessonForm(options: {
  /** Of the timetable, as they are now */
  lessons: Accessor<Lesson[]>;
  edited?: { place: number; lesson: Lesson } | undefined;
}) {
  const { edited } = options;
  const [fields, setFields] = createSignal<LessonForm>(formOf(edited?.lesson));
  const [isRefused, setRefused] = createSignal(false);
  const check = createMemo(() =>
    checked(fields(), options.lessons(), edited?.place),
  );
  const problems = createMemo(() => (isRefused() && check().problems) || {});
  return {
    fields,
    change: (changes: Partial<LessonForm>) =>
      void setFields((now) => ({ ...now, ...changes })),
    edited,
    check,
    /** From then on it says what is wrong. */
    refuse: () => void setRefused(true),
    /** What to say at a field */
    problem(field: Field) {
      const problem = problems()[field];
      return problem && text(problem, { max: MOST_GROUPS });
    },
  };
}

export type Form = ReturnType<typeof createLessonForm>;
