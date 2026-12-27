import { toast } from "~/lib/ohmtools/toasts";
import data from "~/lib/texts/data.json";
import { textsOf } from "~/state/language";

const text = textsOf(data);

/** For who listens: a message in the page is `inert` as all of it is by then, this one stands beside its `body`. */
export function announceStart() {
  const said = document.createElement("div");
  said.role = "alert";
  said.className = "sr-only";
  said.textContent = text("startsAnew");
  document.documentElement.append(said);
}

/** For a slow line: mostly the new page is there before it. */
export const sayStartsAnew = () =>
  setTimeout(() => {
    toast(text("startsAnew"), { duration: 30_000 });
    announceStart();
  }, 500);
