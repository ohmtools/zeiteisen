import { resolveTemplate } from "@solid-primitives/i18n";

import texts from "~/lib/texts/groups.json";
import type { SayGroups } from "./say";

const sayIn =
  (language: "de" | "en"): SayGroups =>
  (key, values = {}) => {
    const text = texts[key][language];
    if (typeof text !== "string") throw new Error(`${key} depends on a number`);
    return resolveTemplate(text, values);
  };

export const say = { de: sayIn("de"), en: sayIn("en") };
