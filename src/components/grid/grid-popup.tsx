import { makeEventListener } from "@solid-primitives/event-listener";
import { createMediaQuery } from "@solid-primitives/media";
import type { JSX } from "@solidjs/web";
import { createMemo, createSignal } from "solid-js";

import { PopupPopover } from "~/components/ohmtools/popup-popover";
import type { PressedAt } from "~/lib/grid/opened";
import { controlsIn } from "~/lib/ohmtools/controls";
import { focusQuietly } from "~/lib/ohmtools/last-used";
import { QUERIES } from "~/lib/ohmtools/steps";
import { cn } from "~/lib/utils";
import { useApp } from "~/state/app";
import "./sheet.css";

const OPENERS = "[data-block], [data-chip]";
/** They open, close and go on by themselves, with one press. */
const isAtOpener = (event: Event | undefined) =>
  event instanceof MouseEvent &&
  event.target instanceof Element &&
  event.target.closest(OPENERS) !== null;

interface Props {
  isOpen: boolean;
  /** What it is about, in the grid as it is now */
  element: () => HTMLElement | undefined;
  at: PressedAt | undefined;
  /** At the press only while the window stays as it is */
  hangsAt: "press" | "element";
  side: "right" | "bottom";
  title: string;
  /** The content has a heading of its own. */
  isTitleHidden?: boolean;
  children: JSX.Element;
}

/** What a press in the grid opens: beside it, on a low screen a sheet, on a phone a drawer */
export function GridPopup(props: Props) {
  const { open } = useApp();
  const isShort = createMediaQuery(QUERIES.short);

  // In a window of another size the pressed point means nothing any more.
  const [past, setPast] = createSignal<{ at: Props["at"] }>();
  const anchor = createMemo(() => {
    if (!props.isOpen) return undefined;
    const isPast = props.hangsAt === "element" || props.at === past()?.at;
    return (!isPast && props.at) || props.element();
  });
  makeEventListener(window, "resize", () => {
    if (!props.isOpen) return;
    // Later than the grid, which lays out its columns in the next frame.
    requestAnimationFrame(() =>
      setTimeout(() => {
        setPast({ at: props.at });
        props.element()?.scrollIntoView({ block: "nearest" });
      }),
    );
  });

  /**
   * A sheet has the focus also when a pointer has opened it. And the parts of the popup know nothing of a key
   * that was pressed before they were there.
   */
  const takeFocus = (content: HTMLElement) =>
    void setTimeout(() => {
      const scroller = content.closest<HTMLElement>("[data-popup-scroller]");
      if (!scroller || scroller.contains(document.activeElement)) return;
      if (props.at === null) focusQuietly(controlsIn(scroller)[0] ?? scroller);
      else if (isShort()) focusQuietly(scroller);
    });

  return (
    <PopupPopover
      open={props.isOpen}
      onOpenChange={(isOpen, event) =>
        !isOpen && !isAtOpener(event) && open.hide()
      }
      anchor={anchor()}
      side={props.side}
      align="start"
      title={props.title}
      titleHidden={props.isTitleHidden ?? false}
      class={cn(
        "grid-popup wrap-anywhere compact:w-80 short:w-full",
        !props.isTitleHidden && "compact:[&>h2]:not-sr-only",
      )}
    >
      <div ref={takeFocus} class="contents">
        {props.children}
      </div>
    </PopupPopover>
  );
}
