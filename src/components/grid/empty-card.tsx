import { createMemo, flush, Show } from "solid-js";

import { FirstButton } from "~/components/first/buttons";
import { CalendarDays } from "~/components/first/icons";
import type { Empty } from "~/lib/grid/empty";
import grid from "~/lib/texts/grid.json";
import time from "~/lib/texts/time.json";
import { nextAfter, nextTexts } from "~/lib/time/next";
import { type App, useApp } from "~/state/app";
import { textsOf } from "~/state/language";
import { focusGrid } from "./focus-grid";

const sayTime = textsOf(time);
const text = textsOf(grid);

interface Says {
  title: string;
  text: string;
  button?: { name: string; look: "default" | "secondary"; onClick: () => void };
}

function ofWeek({ plan, profiles, semester }: App): Says {
  const next = nextAfter(plan.week(), profiles.open().timetables, semester());
  const title = sayTime("emptyWeekTitle");
  if (!next) return { title, text: sayTime("emptyWeekNoneFollow") };
  const { text, button } = nextTexts(next, sayTime);
  const { week, column } = next;
  const onClick = () => {
    plan.goTo({ week, column });
    // The card goes, and with it the button that was pressed.
    flush();
    focusGrid();
  };
  return { title, text, button: { name: button, look: "secondary", onClick } };
}

function ofProfile({ profiles, open }: App): Says {
  const { name, isLocked } = profiles.open();
  return {
    title: text("emptyProfileTitle", { name }),
    text: text("emptyProfileText"),
    ...(!isLocked && {
      button: {
        name: text("emptyProfileAdd"),
        look: "default",
        onClick: () =>
          open.show({
            kind: "picker",
            about: { profile: name, isChange: true },
            onStored: focusGrid,
          }),
      },
    }),
  };
}

const ofSwitches = ({ open }: App): Says => ({
  title: text("allOffTitle"),
  text: text("allOffText"),
  button: {
    name: text("allOffButton"),
    look: "secondary",
    onClick: () => open.panels.show("groups"),
  },
});

const SAYS = { profile: ofProfile, allOff: ofSwitches, week: ofWeek };

/** Over the hours, beside their labels. Swipes and the wheel reach the grid around it. */
export function EmptyCard(props: { because: Empty }) {
  const app = useApp();
  const says = createMemo(() => SAYS[props.because](app));
  return (
    <div class="pointer-events-none absolute top-(--rows) right-0 bottom-0 left-(--labels) z-20 flex items-center justify-center p-3 [container-type:size]">
      <div class="pointer-events-auto flex max-h-full w-full max-w-80 flex-col items-center gap-4 rounded-lg bg-background/80 p-4 text-center wrap-anywhere backdrop-blur-sm short:w-auto short:max-w-168 short:flex-row short:text-left">
        <div class="flex size-9 items-center justify-center rounded-md bg-secondary short:hidden [@container(height<18rem)]:hidden">
          <CalendarDays class="size-5" />
        </div>
        <div class="flex min-h-0 min-w-0 flex-col gap-1 overflow-y-auto short:self-stretch">
          <h2 class="text-base font-semibold">{says().title}</h2>
          <p class="text-sm text-muted-foreground">{says().text}</p>
        </div>
        <Show when={says().button}>
          {(button) => (
            <FirstButton
              look={button().look}
              class="w-full short:w-auto"
              onClick={() => button().onClick()}
            >
              {button().name}
            </FirstButton>
          )}
        </Show>
      </div>
    </div>
  );
}
