import { LatePopup } from "~/components/late-popup";
import { late } from "~/lib/ohmtools/late";

const parts = late(() => import("./settings-dialogs"));
const debug = late(() => import("./debug-dialog"));

/** Above the settings; the skill's comes from the picker, too. */
export const SettingsPopups = () => (
  <>
    <LatePopup
      kind="degreeProgramNames"
      part={() => parts()?.DegreeProgramNamesDialog}
    />
    <LatePopup
      kind="ownDegreePrograms"
      part={() => parts()?.OwnDegreeProgramsDialog}
    />
    <LatePopup kind="skill" part={() => parts()?.SkillDialog} />
    <LatePopup
      kind="catalogAddress"
      part={() => parts()?.CatalogAddressDialog}
    />
    <LatePopup kind="loadBackup" part={() => parts()?.LoadBackupQuestion} />
    <LatePopup kind="deleteData" part={() => parts()?.DeleteDataDialog} />
    <LatePopup kind="debugInfo" part={() => debug()?.DebugDialog} />
  </>
);
