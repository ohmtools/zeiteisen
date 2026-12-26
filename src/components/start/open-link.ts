import { untrack } from "solid-js";

import { profileOf } from "~/lib/links/known";
import { readLink } from "~/lib/links/reading";
import { toast } from "~/lib/ohmtools/toasts";
import model from "~/lib/texts/model.json";
import start from "~/lib/texts/start-late.json";
import type { App } from "~/state/app";
import { textsOf } from "~/state/language";

const text = textsOf(start);
const modelText = textsOf(model);

/** What the link in the address holds is asked about, or its profile opens if there is one already. */
export function openLink({ profiles, open }: App, goHome: () => void) {
  const link = location.hash;
  const linked = readLink(link);
  if (!linked) {
    goHome();
    toast.error(modelText("noLinkNorProfileFile"));
    return;
  }
  const [all, now] = untrack(() => [profiles.all(), profiles.open()]);
  const known = profileOf(linked, all, now);
  if (!known) return open.show({ kind: "import", link });
  goHome();
  if (known.name === now.name) return;
  profiles.choose(known.name);
  toast.info(text("linkKnown", { name: known.name }));
}
