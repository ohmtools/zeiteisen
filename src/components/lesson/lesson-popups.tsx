import { Dynamic } from "@solidjs/web";
import { Show } from "solid-js";

import { hideMissed, LatePopup } from "~/components/late-popup";
import { late } from "~/lib/ohmtools/late";
import { useApp } from "~/state/app";

// The question before the form closes as the form opens: so what draws the form is there with both.
const parts = late(async () => {
  const [dialogs] = await Promise.all([
    import("./lesson-dialogs"),
    import("~/components/ohmtools/popup-dialog-parts"),
  ]);
  return dialogs;
});

/** Writing and copying a class, and taking an update of its timetable */
export function LessonPopups() {
  const written = useApp().open.popupOf("lesson");
  hideMissed(() => written.isOpen() && !parts());
  return (
    <>
      <Show when={written.last()}>
        <Dynamic component={parts()?.LessonPopup} />
      </Show>
      <LatePopup kind="copy" part={() => parts()?.CopyDialog} />
      <LatePopup kind="update" part={() => parts()?.UpdateDialog} />
    </>
  );
}
