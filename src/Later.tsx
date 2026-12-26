import { onSettled } from "solid-js";

import { ExportPopups } from "~/components/export/export-popups";
import { GridPopups } from "~/components/grid/grid-popups";
import { GroupsPanel } from "~/components/groups/groups-panel";
import { ImportPopup } from "~/components/import/import-popup";
import { hideFrameless } from "~/components/late-popup";
import { LessonPopups } from "~/components/lesson/lesson-popups";
import { NotesPanel } from "~/components/notes/notes-panel";
import { PickerPopup } from "~/components/picker/picker-popup";
import { ProfileMenu } from "~/components/profiles/profile-menu";
import { ProfilePopups } from "~/components/profiles/profile-popups";
import { afterStart } from "~/components/start/after-start";
import { Settings } from "~/components/settings/settings";
// The welcome's third button asks for it: so it is there with the press.
import "~/components/welcome/empty-timetable";
import "~/state/undo-holds-rest";
import { useApp } from "~/state/app";
import { createLater, LaterContext } from "~/state/later";

// Else it would come with the first dialog, and import and picker did not open on a first visit gone offline.
import("~/components/ohmtools/popup-dialog-parts").catch(() => {});

/**
 * What a closed app does not show: panels, settings, popups. Each part stands here from the start on and
 * shows itself by `app.open`. What weighs much and opens rarely is loaded by its part in turn.
 */
export default function Later() {
  const app = useApp();
  const later = createLater(app);
  onSettled(() => app.setLater(later));
  afterStart();
  hideFrameless();
  return (
    <LaterContext value={later}>
      <GroupsPanel />
      <NotesPanel />
      <Settings />
      <ProfileMenu />
      <ProfilePopups />
      <PickerPopup />
      <ExportPopups />
      <ImportPopup />
      <LessonPopups />
      <GridPopups />
    </LaterContext>
  );
}
