import { profileOf } from "~/lib/links/known";
import { readLink } from "~/lib/links/reading";
import { toast } from "~/lib/ohmtools/toasts";
import model from "~/lib/texts/model.json";
import start from "~/lib/texts/start-late.json";
import type { App } from "~/state/app";
import { textsOf } from "~/state/language";

import { linkIn } from "./follow-links";

const text = textsOf(start);
const sayModel = textsOf(model);

/** What the link in the address holds is asked about, or its profile opens if there is one already. */
export function openLink({ profiles, open }: App, goHome: () => void) {
  const link = location.hash;
  const linked = readLink(link);
  const asked = linkIn(open.popup());
  if (!linked) {
    // The question about an earlier link stays, and so does that link.
    if (asked) history.replaceState(history.state, "", asked);
    else goHome();
    toast.error(sayModel("noLinkNorProfileFile"));
    return;
  }
  const now = profiles.open();
  const known = profileOf(linked, profiles.all(), now);
  if (!known) return open.show({ kind: "import", link });
  goHome();
  if (asked) open.hide();
  if (known.name === now.name) return;
  profiles.choose(known.name);
  toast.info(text("linkKnown", { name: known.name }));
}
