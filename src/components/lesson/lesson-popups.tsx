import { Dynamic } from "@solidjs/web";
import { Show } from "solid-js";

import { callOff } from "~/components/call-off";
import { hideMissed, LatePopup } from "~/components/late-popup";
import { late } from "~/lib/ohmtools/late";
import { useApp } from "~/state/app";

// All that they show at once, or after a question: what is missing later would leave an open popup empty.
const parts = late(async () => {
  const [dialogs] = await Promise.all([
    import("./lesson-dialogs"),
    import("~/components/ohmtools/popup-dialog-parts"),
    import("~/components/ohmtools/popup-question-parts"),
    import("~/components/ohmtools/popup-select-parts"),
  ]);
  return dialogs;
});

export function LessonPopups() {
  const written = useApp().open.popupOf("lesson");
  const isMissing = () => written.isOpen() && !parts();
  hideMissed(isMissing);
  callOff(isMissing);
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
