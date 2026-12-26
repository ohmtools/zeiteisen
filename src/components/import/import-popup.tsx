import { LatePopup } from "~/components/late-popup";
import { late } from "~/lib/ohmtools/late";

const parts = late(() => import("./import-dialog"));

export const ImportPopup = () => (
  <LatePopup kind="import" part={() => parts()?.ImportDialog} />
);
