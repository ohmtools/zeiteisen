import type texts from "~/lib/texts/time.json";
import type lateTexts from "~/lib/texts/time-late.json";

type Say<Texts> = (
  key: keyof Texts,
  values?: Record<string, string | number>,
) => string;

/** Says a text of `lib/texts/time.json` in the language of the app. */
export type SayTime = Say<typeof texts>;

/** The same with `lib/texts/time-late.json`, which the first load does without */
export type SayLate = Say<typeof texts & typeof lateTexts>;
