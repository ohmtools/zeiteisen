import { LatePopup } from "~/components/late-popup";

import { PickerDialog } from "./picker-dialog";

/** Not loaded with the press: it has to open offline, too, where no service worker is. */
export const PickerPopup = () => (
  <LatePopup kind="picker" part={() => PickerDialog} />
);
