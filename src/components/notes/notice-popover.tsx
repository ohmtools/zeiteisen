import type { JSX } from "@solidjs/web";
import { flush, For, Show, untrack } from "solid-js";

import type { PopupProps } from "~/components/late-popup";
import { focusInGroups } from "~/components/groups/spots";
import { PopupPopover } from "~/components/ohmtools/popup-popover";
import { Button } from "~/components/ui/button";
import { edited } from "~/lib/notes/insert";
import type { Lead } from "~/lib/notes/leads";
import { noticeOf, textInstead } from "~/lib/notes/say";
import { focusQuietly } from "~/lib/ohmtools/last-used";
import common from "~/lib/texts/common.json";
import notes from "~/lib/texts/notes.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { useLater } from "~/state/later";
import { sayNotes } from "~/state/notes";
import { closePopup } from "~/components/closing";
import { pieceAt } from "./pressed";

const text = textsOf({ ...notes, ...common });

export function NoticePopover(props: PopupProps<"notesNotice">) {
  const { open, profiles } = useApp();
  const { notes, picks } = useLater();
  const { text: before, piece, at, anchor } = props.popup;
  const { link, from, to } = piece;
  const view = anchor.closest<HTMLElement>("[role=textbox]")!;
  const lead = untrack(() => notes.leadOf(link)) as Exclude<
    Lead,
    { kind: "found" }
  >;
  const notice = untrack(() => noticeOf(link, lead, sayNotes));

  /** The focus goes to the link that stands there then, else to the notes. */
  const answer = (act: () => void) => () => {
    const place = notes.lineNow(before, at.line);
    act();
    closePopup(open, () => {
      const answered =
        place === undefined ? undefined : pieceAt(view, { ...at, line: place });
      focusQuietly(answered ?? view);
    });
  };
  const replaceBy = (next: string) =>
    answer(() =>
      notes.changeLine(before, at.line, (now) =>
        edited(now, { from, to, text: next }),
      ),
    );

  const showInGroups = ({ held }: Extract<Lead, { kind: "off" }>) => {
    closePopup(open, () => {
      picks.show({ timetable: held.timetable, group: held.lesson.group });
      flush();
      focusInGroups();
    });
  };
  return (
    <PopupPopover
      title={notice.title}
      open={props.isOpen}
      onOpenChange={(isOpen) => !isOpen && open.hide()}
      anchor={anchor}
      class="gap-3 wrap-anywhere compact:w-80"
    >
      <div class="flex flex-col gap-1">
        <p aria-hidden="true" class="font-medium narrow:hidden">
          {notice.title}
        </p>
        <p class="text-muted-foreground">{notice.text}</p>
      </div>
      <div class="flex flex-col gap-2">
        <Show when={lead.kind === "off" && lead}>
          {(off) => (
            <Action onClick={() => showInGroups(off())}>
              {text("showInGroups")}
            </Action>
          )}
        </Show>
        <Show when={lead.kind === "elsewhere" && lead}>
          {(other) => (
            <Action onClick={answer(() => profiles.choose(other().profile))}>
              {text("switchProfile", { profile: other().profile })}
            </Action>
          )}
        </Show>
        <For each={lead.kind === "gone" ? lead.instead : []}>
          {({ link, detail }) => (
            <Action onClick={replaceBy(link)}>
              <span>{text("linkAgain")}</span>
              <span class="font-mono text-xs">{detail}</span>
            </Action>
          )}
        </For>
        <Action onClick={replaceBy(textInstead(link, sayNotes))}>
          {text("keepAsText")}
        </Action>
      </div>
    </PopupPopover>
  );
}

const Action = (props: { onClick: () => void; children: JSX.Element }) => (
  <Button
    variant="outline"
    onClick={props.onClick}
    class="justify-between gap-3 text-left narrow:min-h-11 pointer-coarse:min-h-11"
  >
    {props.children}
  </Button>
);
