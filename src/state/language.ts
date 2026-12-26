import { createRoot, createSignal } from "solid-js";

import { type Both, type Text, textIn, type Values } from "~/lib/language";
import { type Language, languageOf } from "~/lib/ohmtools/language";
import { LANGUAGE_KEY } from "~/lib/storage-first";

import { createStored } from "./stored";

/** Stored is only what was chosen: who never chose follows the browser. */
const chosen = createRoot(() =>
  createStored<string | null>({
    key: LANGUAGE_KEY,
    read: (text) => text,
    write: (language) => language ?? "",
  }),
);

const preferred = () => {
  const { languages, language } = navigator;
  // Some web views leave the list empty.
  return languageOf(null, languages.length ? languages : [language]);
};
const [ofDevice, setOfDevice] = createRoot(() => createSignal(preferred()));
// A page in the browser's history does not hear of a change.
for (const event of ["languagechange", "pageshow"])
  addEventListener(event, () => setOfDevice(preferred()));

export const language = () => languageOf(chosen.value(), [ofDevice()]);

export const chooseLanguage = (language: Language) =>
  chosen.change(() => language);

/** The texts of one file, in the language shown: `text("deleteNamed", { name })` */
export const textsOf =
  <Key extends string>(texts: Record<Key, Text>) =>
  (key: Key, values?: Values): string =>
    textIn(language(), texts[key], values);

/** A text that comes with its data, such as the title of a day without lectures */
export const inLanguage = (text: Both): string => text[language()];
