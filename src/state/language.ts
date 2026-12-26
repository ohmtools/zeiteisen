import { resolveTemplate } from "@solid-primitives/i18n";
import { createRoot } from "solid-js";

import type { Both } from "~/lib/language";
import { type Language, languageOf } from "~/lib/ohmtools/language";
import { LANGUAGE_KEY } from "~/lib/storage";

import { createStored } from "./stored";

/** Stored is only what was chosen: who never chose follows the browser. */
const chosen = createRoot(() =>
  createStored<string | null>({
    key: LANGUAGE_KEY,
    read: (text) => text,
    write: (language) => language ?? "",
  }),
);

/** Some web views leave the list empty. */
const ofDevice = () =>
  navigator.languages.length ? navigator.languages : [navigator.language];

export const language = () => languageOf(chosen.value(), ofDevice());

export const chooseLanguage = (language: Language) =>
  chosen.change(() => language);

type Values = Record<string, string | number>;

/** The texts of one file, in the language shown: `text("deleteNamed", { name })` */
export const textsOf =
  <Key extends string>(texts: Record<Key, Both>) =>
  (key: Key, values?: Values): string =>
    resolveTemplate(texts[key][language()], values);

/** A text that comes with its data, such as the title of a day without lectures */
export const inLanguage = (text: Both): string => text[language()];
