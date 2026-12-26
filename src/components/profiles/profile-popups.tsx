import { LatePopup } from "~/components/late-popup";
import { late } from "~/lib/ohmtools/late";

const parts = late(() => import("./name-dialogs"));

/** The names of profiles and timetables */
export const ProfilePopups = () => (
  <>
    <LatePopup kind="renameProfile" part={() => parts()?.RenameProfileDialog} />
    <LatePopup
      kind="duplicateProfile"
      part={() => parts()?.DuplicateProfileDialog}
    />
    <LatePopup
      kind="manageTimetable"
      part={() => parts()?.ManageTimetableDialog}
    />
  </>
);
