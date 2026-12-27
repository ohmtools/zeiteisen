import { spelled } from "~/lib/model/names";

/** What a text field offers. `hint`: a word on it, by which it is found, too */
export interface Suggestion {
  value: string;
  hint?: string;
}

const MOST = 50;

/** Those that hold what is typed, wherever it stands */
export function suggested(all: Suggestion[], typed: string): Suggestion[] {
  const query = spelled(typed.trim());
  return all
    .filter(({ value, hint = "" }) =>
      [value, hint].some((text) => spelled(text).includes(query)),
    )
    .slice(0, MOST);
}
