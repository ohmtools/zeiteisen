import { LatePopup } from "~/components/late-popup";

import { ImportDialog } from "./import-dialog";

/** Not only fetched with the press: a link opens it too, and it has to come on a first visit gone offline. */
export const ImportPopup = () => (
  <LatePopup kind="import" part={() => ImportDialog} />
);
