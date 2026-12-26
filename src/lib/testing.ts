import { type Say, type Text, textIn, type Values } from "./language";
import type { Language } from "./ohmtools/language";
import groups from "./texts/groups.json";
import model from "./texts/model.json";
import time from "./texts/time.json";
import timeLate from "./texts/time-late.json";

/** What `textsOf` gives in the browser, in both languages */
export function sayingOf<Texts extends Record<string, Text>>(texts: Texts) {
  const sayIn =
    (language: Language): Say<Texts> =>
    (key, values?: Values) =>
      textIn(language, texts[key], values);
  return { de: sayIn("de"), en: sayIn("en") };
}

export const sayGroups = sayingOf(groups);
export const sayModel = sayingOf(model);
export const sayTime = sayingOf({ ...time, ...timeLate });
