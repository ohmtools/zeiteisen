import { createEventListener } from "@solid-primitives/event-listener";
import { bindViewport } from "@ui-sdk/core";
import { createEffect, flush, onSettled, Show } from "solid-js";

import { returnToGrid } from "~/components/grid/focus";
import { LatePopup } from "~/components/late-popup";
import { Panel } from "~/components/ohmtools/panel";
import { lengthText } from "~/lib/notes/file";
import { late } from "~/lib/ohmtools/late";
import header from "~/lib/texts/header.json";
import notes from "~/lib/texts/notes.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { written } from "~/state/notes";
import { PANEL_COLUMNS } from "~/state/open";
import { FileButtons } from "./file-buttons";
import { InsertBar } from "./insert-bar";
import { asksForNotes } from "./keys";
import { NotesText } from "./notes-text";
import { createWriter } from "./writer";

const text = textsOf({ ...notes, ...header });
const popups = late(() => import("./popups"));

export function NotesPanel() {
  const { panels, settings } = useApp().open;
  const { notes } = useLater();
  const panel = panels.panel("notes");

  /** Whoever opened it by its key goes on in the grid once it is closed. */
  let isByKey = false;
  createEffect(
    () => panel.open,
    (isOpen) => {
      if (!isOpen) isByKey = false;
    },
  );
  const close = () => {
    const leadsToGrid = isByKey;
    panel.onClose();
    if (!leadsToGrid) return;
    flush();
    returnToGrid();
  };
  createEventListener(window, "keydown", (event) => {
    if (!asksForNotes(event)) return;
    // The letter would go into the text that it opens.
    event.preventDefault();
    settings.hide();
    isByKey ||= !panels.isOpen("notes");
    notes.ask({ kind: "write" });
  });

  return (
    <>
      <Panel
        {...PANEL_COLUMNS.notes}
        open={panel.open}
        order={panel.order}
        onClose={close}
        title={text("notes")}
        actions={<FileButtons />}
      >
        <Content />
      </Panel>
      <LatePopup kind="notesNotice" part={() => popups()?.NoticePopover} />
    </>
  );
}

function Content() {
  const { notes } = useLater();
  const writer = createWriter();
  const length = () => lengthText(notes.text().length, text, written);
  let content!: HTMLDivElement;
  onSettled(() => bindViewport(content));
  return (
    <div
      ref={(element) => (content = element)}
      class="flex min-h-0 flex-1 flex-col gap-4 narrow:pb-[max(0px,calc(var(--keyboard-inset,0px)-max(1rem,env(safe-area-inset-bottom))))]"
    >
      <p class="text-xs text-muted-foreground">{text("notesOnlyHere")}</p>
      <Show when={length()}>
        <p role="status" class="text-sm text-muted-foreground">
          {length()}
        </p>
      </Show>
      <InsertBar writer={writer} />
      <NotesText writer={writer} />
    </div>
  );
}
