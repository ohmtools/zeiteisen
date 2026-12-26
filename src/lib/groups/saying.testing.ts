import { textIn } from "~/lib/language";
import type { Language } from "~/lib/ohmtools/language";
import texts from "~/lib/texts/groups.json";
import type { SayGroups } from "./say";

/** Without a browser there is no `textsOf`. */
const sayIn =
  (language: Language): SayGroups =>
  (key, values) =>
    textIn(language, texts[key], values);

export const say = { de: sayIn("de"), en: sayIn("en") };
