import { AtSign, Heading, Link, SquareCheck } from "@lucide/solid";
import { createMediaQuery } from "@solid-primitives/media";
import { type ComponentProps, Dynamic, type JSX } from "@solidjs/web";
import { createEffect, flush, omit } from "solid-js";

import { hideMissed } from "~/components/late-popup";
import { PopupPopover } from "~/components/ohmtools/popup-popover";
import { Button } from "~/components/ui/button";
import { late } from "~/lib/ohmtools/late";
import { QUERIES } from "~/lib/ohmtools/steps";
import notes from "~/lib/texts/notes.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { isEscape } from "./fields";
import type { InsertPopup, Writer } from "./writer";

const text = textsOf(notes);
const popups = late(() => import("./popups"));

/** Inserts at the caret; a press takes neither it nor the focus from the text. */
export function InsertBar(props: { writer: Writer }) {
  const { open } = useApp();
  let bar!: HTMLDivElement;
  hideMissed(
    () => props.writer.popup() !== undefined && !popups(),
    () => props.writer.closePopup(),
  );
  /** It may still be called off, as an open popup can, or it would open later over something else. */
  createEffect(
    () => props.writer.popup() !== undefined && !popups(),
    (isAwaited) => {
      if (!isAwaited) return;
      const listening = new AbortController();
      const options = { capture: true, signal: listening.signal };
      const leave = (event: Event) => {
        if (!bar.contains(event.target as Node)) open.hide();
      };
      document.addEventListener("pointerdown", leave, options);
      document.addEventListener(
        "focusin",
        (event) => {
          if (!(event.target instanceof HTMLTextAreaElement)) leave(event);
        },
        options,
      );
      document.addEventListener(
        "keydown",
        (event) => {
          if (!isEscape(event)) return;
          event.preventDefault();
          event.stopPropagation();
          props.writer.closePopup();
        },
        options,
      );
      return () => listening.abort();
    },
  );
  // Behind an @ somebody types on at once: the field has to be there with its frame.
  createEffect(popups, () => {});
  return (
    <div
      ref={(element) => void (bar = element)}
      role="toolbar"
      aria-label={text("insert")}
      onFocusOut={({ currentTarget, relatedTarget }) => {
        if (!currentTarget.contains(relatedTarget as Node | null))
          props.writer.forgetPlace();
      }}
      class="@container shrink-0 narrow:order-last narrow:-mx-4 narrow:border-t narrow:px-4 narrow:pt-2"
    >
      <div class="grid grid-cols-2 gap-1 @min-[16.75rem]:grid-cols-4">
        <BarButton
          icon={SquareCheck}
          onClick={() => props.writer.startLine("task")}
        >
          {text("insertTask")}
        </BarButton>
        <BarButton
          icon={Heading}
          onClick={() => props.writer.startLine("heading")}
        >
          {text("insertHeading")}
        </BarButton>
        <BarPopup
          writer={props.writer}
          kind="notesLink"
          icon={Link}
          name={text("insertLink")}
          title={text("linkTitle")}
        >
          <Dynamic component={popups()?.LinkFields} writer={props.writer} />
        </BarPopup>
        <BarPopup
          writer={props.writer}
          kind="notesClass"
          icon={AtSign}
          name={text("insertClass")}
          title={text("pickerTitle")}
        >
          <Dynamic component={popups()?.ClassPicker} writer={props.writer} />
        </BarPopup>
      </div>
    </div>
  );
}

const BarButton = (
  props: Omit<ComponentProps<typeof Button>, "class"> & { icon: typeof Link },
) => (
  <Button
    variant="ghost"
    {...omit(props, "icon")}
    onMouseDown={(event) => event.preventDefault()}
    class="h-11 min-w-11 flex-col gap-0.5 px-0 py-0 text-xs font-normal"
  >
    <Dynamic component={props.icon} />
    {props.children}
  </Button>
);

function BarPopup(props: {
  writer: Writer;
  kind: InsertPopup;
  icon: typeof Link;
  name: string;
  title: string;
  children: JSX.Element;
}) {
  const { open } = useApp();
  const isShort = createMediaQuery(QUERIES.short);
  const change = (isOpen: boolean, event?: Event) => {
    if (isOpen) {
      props.writer.openPopup(props.kind);
      flush();
    } else if (event instanceof FocusEvent) open.hide();
    else props.writer.closePopup();
  };
  return (
    <PopupPopover
      title={props.title}
      // Without its fields it would take the focus, and what is typed on would be lost.
      open={props.writer.popup() === props.kind && popups() !== undefined}
      onOpenChange={change}
      side={isShort() ? "left" : "bottom"}
      class="compact:w-80"
      trigger={(trigger) => (
        <BarButton {...trigger} icon={props.icon}>
          {props.name}
        </BarButton>
      )}
    >
      {props.children}
    </PopupPopover>
  );
}
