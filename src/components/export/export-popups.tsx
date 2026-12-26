import { LatePopup } from "~/components/late-popup";
import { late } from "~/lib/ohmtools/late";

const parts = late(() => import("./export-dialogs"));

export const ExportPopups = () => (
  <>
    <LatePopup kind="sendFiles" part={() => parts()?.SendFilesDialog} />
    <LatePopup kind="calendarSpan" part={() => parts()?.CalendarSpanDialog} />
  </>
);
