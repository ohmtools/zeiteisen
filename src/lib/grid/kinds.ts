import type { Kind } from "~/lib/model/lesson";
import type details from "~/lib/texts/details.json";

/** The key of a kind's full name in `lib/texts/details.json` */
export const KIND_NAMES = {
  SU: "kindLecture",
  Pr: "kindLaboratory",
  Ue: "kindExercise",
  Tu: "kindTutorial",
  S: "kindSeminar",
  WF: "kindElective",
} as const satisfies Record<Kind, keyof typeof details>;
