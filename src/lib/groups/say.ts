import type texts from "~/lib/texts/groups.json";

/** Says a text of `lib/texts/groups.json` in the language of the app. */
export type SayGroups = (
  key: keyof typeof texts,
  values?: Record<string, string | number>,
) => string;
