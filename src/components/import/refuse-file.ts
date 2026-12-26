import { messageOfRefusal, type Refusal } from "~/lib/files/reading";
import { toast } from "~/lib/ohmtools/toasts";
import model from "~/lib/texts/model.json";
import { textsOf } from "~/state/language";

const sayModel = textsOf(model);

/** Says why a file is not taken. */
export function refuseFile(file: string, refusal: Refusal) {
  const { text, details } = messageOfRefusal(file, refusal, sayModel);
  toast.error(text, { description: details || undefined });
}
