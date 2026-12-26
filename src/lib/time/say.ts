import type { Say } from "~/lib/language";
import type texts from "~/lib/texts/time.json";
import type lateTexts from "~/lib/texts/time-late.json";

export type SayTime = Say<typeof texts>;

/** The same with `lib/texts/time-late.json`, which the first load does without */
export type SayLate = Say<typeof texts & typeof lateTexts>;
