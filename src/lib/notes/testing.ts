import { reference } from "../../../test/reference";
import type { Profile } from "~/lib/model/profile";
import type { Semester } from "~/lib/model/semester";
import { profilesIn } from "~/lib/model/testing";
import type { Language } from "~/lib/ohmtools/language";
import notes from "~/lib/texts/notes.json";
import { sayingOf, sayTime } from "~/lib/testing";
import type { SayNotes } from "./say";

const sayNotes = sayingOf(notes);

/** What `lib/notes/` says */
export const say: Record<Language, SayNotes> = {
  de: { notes: sayNotes.de, time: sayTime.de },
  en: { notes: sayNotes.en, time: sayTime.en },
};

export const inBoth = <T>(said: (say: SayNotes) => T) => ({
  de: said(say.de),
  en: said(say.en),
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
