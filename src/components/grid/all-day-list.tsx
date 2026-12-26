import { createEffect, createMemo, For } from "solid-js";

import { allDayTitle } from "~/lib/grid/texts";
import { eventNote } from "~/lib/time/when";
import { useApp } from "~/state/app";
import { inLanguage, language } from "~/state/language";
import { sayTime } from "~/state/say-time";
import { GridPopup } from "./grid-popup";

/** The events of a chip in the all-day row */
export function AllDayList() {
  const { open, plan } = useApp();
  const popup = open.popupOf("allDay");
  const columns = () => popup.last()?.columns ?? [];
  const events = createMemo(() => {
    const [first] = columns();
    return first ? plan.events()[first] : [];
  });
  createEffect(
    () => popup.isOpen() && !events().length,
    (isEmpty) => {
      if (isEmpty) open.hide();
    },
  );
  return (
    <GridPopup
      isOpen={popup.isOpen()}
      element={() =>
        document.querySelector<HTMLElement>(
          `[data-chip="${columns().join()}"]`,
        ) ?? undefined
      }
      at={popup.last()?.at}
      hangsAt="element"
      side="bottom"
      title={allDayTitle(columns(), sayTime)}
    >
      <ul class="flex flex-col gap-3">
        <For each={events()}>
          {(event) => (
            <li>
              <p class="font-semibold">{inLanguage(event.title)}</p>
              <p class="text-xs text-muted-foreground">
                {eventNote(event, language(), sayTime)}
              </p>
            </li>
          )}
        </For>
      </ul>
    </GridPopup>
  );
}
