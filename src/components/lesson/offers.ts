import { type Accessor, createMemo } from "solid-js";

import type { LessonForm } from "~/lib/lesson/form";
import type { Suggestion } from "~/lib/lesson/suggested";
import {
  lessonsIn,
  type Offered,
  offersFor,
  otherCodes,
  usualTimes,
} from "~/lib/lesson/suggestions";
import type { DegreeProgram } from "~/lib/model/degree-programs";
import type { Profile } from "~/lib/model/profile";
import { moduleOf } from "~/lib/modules";
import { inLanguage, language } from "~/state/language";

/** What the fields of the form suggest: what the classes of all profiles have */
export function createOffers(options: {
  profiles: Accessor<Profile[]>;
  programs: Accessor<DegreeProgram[]>;
  fields: Accessor<LessonForm>;
}) {
  const { fields, programs } = options;
  const lessons = createMemo(() =>
    lessonsIn(options.profiles().flatMap(({ timetables }) => timetables)),
  );
  // What is typed into the other fields must not sort them all again.
  const name = createMemo(() => fields().name);
  const kinds = createMemo(() => fields().kinds);
  const degreeProgram = createMemo(() => fields().degreeProgram);
  const usedAs = (field: Offered) =>
    offersFor(field, lessons(), { name: name(), kinds: kinds() }, language());
  const plain = (field: Offered) =>
    createMemo<Suggestion[]>(() => usedAs(field).map((value) => ({ value })));

  const names = createMemo<Suggestion[]>(() => {
    const used = usedAs("name");
    const program = programs().find(({ name }) => name === degreeProgram());
    const codes = program?.modules.map(({ code }) => code) ?? [];
    return [...used, ...otherCodes(codes, used, language())].map((name) => {
      const module = moduleOf(
        { name, degreeProgram: degreeProgram() },
        programs(),
      );
      return module
        ? { value: name, hint: inLanguage(module.name) }
        : { value: name };
    });
  });
  return {
    names,
    groups: plain("group"),
    rooms: plain("room"),
    lecturers: plain("lecturer"),
    times: createMemo(() => usualTimes(lessons())),
  };
}

export type Offers = ReturnType<typeof createOffers>;
