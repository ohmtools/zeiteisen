import { sameName, typedName } from "~/lib/model/names";
import { messageOf, type SayModel } from "~/lib/model/naming";

export interface Judged {
  /** What counts of the text that was typed */
  name: string;
  /** What to say at the field */
  message: string | undefined;
  isUsable: boolean;
}

/** `others`: names it must not have. `texts`: what is said then, and what about no name at all */
export function judged(
  typed: string,
  others: string[],
  say: SayModel,
  texts: { taken: string; empty?: string },
): Judged {
  const name = typedName(typed);
  const isTaken = others.some((other) => sameName(other, name));
  const message = name
    ? (messageOf(name, say) ?? (isTaken ? texts.taken : undefined))
    : texts.empty;
  return { name, message, isUsable: name !== "" && message === undefined };
}
