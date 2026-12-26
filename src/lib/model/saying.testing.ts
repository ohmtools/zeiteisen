import { resolveTemplate } from "@solid-primitives/i18n";

import texts from "~/lib/texts/model.json";
import type { SayModel } from "./naming";

const sayIn =
  (language: "de" | "en"): SayModel =>
  (key, values = {}) =>
    resolveTemplate(texts[key][language], values);

export const say = { de: sayIn("de"), en: sayIn("en") };
