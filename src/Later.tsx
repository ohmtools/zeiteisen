import { onSettled } from "solid-js";

import { ExportPopups } from "~/components/export/export-popups";
import { GroupsPanel } from "~/components/groups/groups-panel";
import { ImportPopup } from "~/components/import/import-popup";
import { CopyDialog } from "~/components/lesson/copy-dialog";
import { LessonPopup } from "~/components/lesson/lesson-popup";
import { UpdatePopup } from "~/components/lesson/update-popup";
import { NotesPanel } from "~/components/notes/notes-panel";
import { ProfileMenu } from "~/components/profiles/profile-menu";
import { Settings } from "~/components/settings/settings";
import { useApp } from "~/state/app";
import { createLater, LaterContext } from "~/state/later";

/**
 * What a closed app does not show: panels, settings, popups. Each part stands here from the start on and
 * shows itself by `app.open`. What weighs much and opens rarely is loaded by its part in turn.
 */
export default function Later() {
  const app = useApp();
  const later = createLater(app);
  onSettled(() => app.setLater(later));
  return (
    <LaterContext value={later}>
      <GroupsPanel />
      <NotesPanel />
      <Settings />
      <ProfileMenu />
      <ExportPopups />
      <ImportPopup />
      <LessonPopup />
      <CopyDialog />
      <UpdatePopup />
    </LaterContext>
  );
}
