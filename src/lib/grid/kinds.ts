import { writtenGroup } from "~/lib/model/groups";
import type { Kind, Lesson } from "~/lib/model/lesson";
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

/** "SU, Ue · 2.1" */
export const kindsText = ({ kinds, group }: Pick<Lesson, "kinds" | "group">) =>
  [kinds.join(", "), group && writtenGroup(group)].filter(Boolean).join(" · ");
