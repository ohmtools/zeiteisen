import { reference } from "../../../test/reference";
import { type Text, textIn, type Values } from "~/lib/language";
import type { Profile } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { profilesIn } from "~/lib/model/stored.testing";
import type { Language } from "~/lib/ohmtools/language";
import notes from "~/lib/texts/notes.json";
import time from "~/lib/texts/time.json";
import type { SayNotes } from "./say";

const sayIn =
  <Key extends string>(texts: Record<Key, Text>, language: Language) =>
  (key: Key, values?: Values) =>
    textIn(language, texts[key], values);

export const sayingIn = (language: Language): SayNotes => ({
  notes: sayIn(notes, language),
  time: sayIn(time, language),
});

export const inBoth = <T>(said: (say: SayNotes) => T) => ({
  de: said(sayingIn("de")),
  en: said(sayingIn("en")),
});

const { plans, dates } = reference("notes-links") as unknown as {
  plans: Record<string, unknown[]>;
  dates: Semester;
};
const { plans: more } = reference("notes-picker") as unknown as {
  plans: Record<string, unknown[]>;
};

/** The profiles of a plan of the reference values; the first is shown. */
export const planOf = (name: string): Profile[] =>
  profilesIn(plans[name] ?? more[name]);

export const SEMESTER = dates;

/** `BEI3/0`, as the reference values name a class */
export const placeName = ({
  timetable,
  place,
}: {
  timetable: string;
  place: number;
}) => `${timetable}/${place}`;
