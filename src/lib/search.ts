import { spelled } from "~/lib/model/names";

/** Whether a text holds what is typed into a search, wherever it stands */
export function searched(typed: string) {
  const wanted = spelled(typed.trim());
  return (text: string) => spelled(text).includes(wanted);
}
