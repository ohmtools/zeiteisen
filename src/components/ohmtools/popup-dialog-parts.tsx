// ohmtools/design: solid/src/components/ohmtools/popup-dialog-parts.tsx (copied by `ohmtools-design add`, do not edit)
import { createResizeObserver } from "@solid-primitives/resize-observer";
import type { JSX } from "@solidjs/web";
import { ChevronLeft, X } from "@lucide/solid";
import { createSignal, Loading, Show, useContext } from "solid-js";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { BOTTOM_BAR } from "~/lib/ohmtools/bottom-bar";
import { WordsContext } from "~/lib/ohmtools/words-context";
import { cn } from "~/lib/utils";
import { PopupFrame, PopupPlace } from "./popup-frame";
import { createPopup } from "./popup-root";

export function PopupDialog(props: {
  open: boolean;
  title: JSX.Element;
  /** A line under the title */
  description?: string;
  /**
   * What each way out runs: a press beside it, Esc, a swipe, the browser's back, the button in the
   * corner. It closes the dialog, too. Without it the dialog waits for its buttons.
   */
  onCancel?: (() => void) | undefined;
  /** The buttons, the main one last */
  footer?: JSX.Element;
  /** On phones a page of its own instead of a drawer, for long ones */
  page?: boolean;
  /** What has the focus first, on every step */
  initialFocus?: () => HTMLElement | undefined;
  /** Another width by `w-…` */
  class?: string;
  children?: JSX.Element;
}) {
  const words = useContext(WordsContext);
  const popup = createPopup({
    place: "centred",
    open: () => props.open,
    onOpenChange: (open) => !open && props.onCancel?.(),
    leavable: () => props.onCancel !== undefined,
    page: () => props.page ?? false,
  });
  const [isScrolled, setIsScrolled] = createSignal(() => {
    popup.opening();
    return false;
  });
  const [footer, setFooter] = createSignal<HTMLElement>();
  createResizeObserver(footer, (_, element) =>
    element
      .closest<HTMLElement>("[data-popup-scroller]")
      ?.style.setProperty("--footer-height", `${element.offsetHeight}px`),
  );
  return (
    <Dialog {...popup.root}>
      <PopupPlace popup={popup}>
        <DialogContent
          {...popup.content}
          initialFocus={() => popup.firstFocus({ named: props.initialFocus })}
        >
          <PopupFrame
            popup={popup}
            onScroll={(top) => setIsScrolled(top > 0)}
            class={cn(
              "flex flex-col gap-4 w-md compact:grid compact:grid-cols-[minmax(0,1fr)] compact:gap-6 compact:p-6",
              popup.page() &&
                "narrow:scroll-pt-14 narrow:scroll-pb-[calc(var(--footer-height,0px)+0.5rem)] narrow:pt-0 narrow:has-[>[data-slot=dialog-footer]:not(:empty)]:pb-0",
              props.class,
            )}
          >
            <DialogHeader
              class={cn(
                popup.page() && "narrow:contents",
                popup.leavable() && "compact:pr-10",
              )}
            >
              <div
                class={cn(
                  "min-w-0",
                  popup.page() &&
                    "narrow:sticky narrow:top-0 narrow:z-10 narrow:-mx-4 narrow:flex narrow:shrink-0 narrow:items-center narrow:gap-2 narrow:bg-background narrow:px-4 narrow:pt-[env(safe-area-inset-top)]",
                )}
              >
                <Show when={popup.page() && popup.leavable()}>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={words().back}
                    class="-ml-2 compact:hidden"
                    onClick={(event) => popup.leave(event)}
                  >
                    <ChevronLeft class="size-5" />
                  </Button>
                </Show>
                <DialogTitle
                  class={
                    popup.page() ? "narrow:truncate narrow:leading-14" : ""
                  }
                >
                  {props.title}
                </DialogTitle>
              </div>
              <Show when={props.description}>
                <DialogDescription>{props.description}</DialogDescription>
              </Show>
            </DialogHeader>
            <Loading>{props.children}</Loading>
            <DialogFooter
              ref={setFooter}
              class={cn(
                popup.page() && [
                  "narrow:sticky narrow:bottom-0 narrow:z-10 narrow:-mx-4 narrow:mt-auto narrow:border-t narrow:bg-background narrow:px-4 narrow:pt-4 narrow:pb-[max(1rem,env(safe-area-inset-bottom))]",
                  BOTTOM_BAR,
                ],
              )}
            >
              {props.footer}
            </DialogFooter>
          </PopupFrame>
          <Show when={popup.leavable()}>
            <div
              class={cn(
                "absolute top-4 right-4 rounded-md narrow:hidden",
                isScrolled() && "popup-glass shadow-none",
              )}
            >
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={words().close}
                onClick={(event) => popup.leave(event)}
              >
                <X />
              </Button>
            </div>
          </Show>
        </DialogContent>
      </PopupPlace>
    </Dialog>
  );
}
