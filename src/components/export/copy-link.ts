import { copyText } from "~/lib/export/copy-text";
import { toast } from "~/lib/ohmtools/toasts";
import data from "~/lib/texts/data.json";
import { textsOf } from "~/state/language";

const text = textsOf(data);

export async function copyLink(link: string): Promise<boolean> {
  const isCopied = await copyText(link);
  if (isCopied) toast.success(text("linkCopied"));
  else toast.error(text("linkNotCopied"));
  return isCopied;
}
