import type { Language } from "~/lib/ohmtools/language";

/** A text in every language of the app */
export type Both = Record<Language, string>;

/** Goes by the value `count`; German and English need no more forms. */
type Forms = { one: string; other: string };
/** An entry of `lib/texts/*.json` */
export type Text = Both | Record<Language, Forms>;
export type Values = Record<string, string | number>;

/** Says a text of a file of `lib/texts/` in the language of the app. */
export type Say<Texts> = (key: keyof Texts, values?: Values) => string;

/** The text with its `{{ values }}`, which stand in it as they are */
export function textIn(
  language: Language,
  text: Text,
  values: Values = {},
): string {
  const one = text[language];
  const template =
    typeof one === "string" ? one : one[values.count === 1 ? "one" : "other"];
  return template.replace(/\{\{ (\w+) \}\}/g, (place, name: string) =>
    String(values[name] ?? place),
  );
}
