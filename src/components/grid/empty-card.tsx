import { createMemo, flush, Show } from "solid-js";

import { FirstButton } from "~/components/first/buttons";
import { CalendarDays } from "~/components/first/icons";
import type { Empty } from "~/lib/grid/empty";
import { createStep, type Step } from "~/lib/ohmtools/steps";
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

const ofSwitches = ({ open }: App, step: Step): Says => ({
  title: text("allOffTitle"),
  text: text("allOffText"),
  // Beside the card the groups are in sight already.
  ...(!(step === "wide" && open.panels.isOpen("groups")) && {
    button: {
      name: text("allOffButton"),
      look: "secondary",
      onClick: () => {
        // The button goes with the press.
        if (step === "wide") focusGrid();
        open.panels.show("groups");
      },
    },
  }),
});

const SAYS = { profile: ofProfile, allOff: ofSwitches, week: ofWeek };

/**
 * Over the hours, beside their labels; where the grid is too low for that, as with large text, all over it.
 * Swipes and the wheel reach the grid around it.
 */
export function EmptyCard(props: { because: Empty }) {
  const app = useApp();
  const step = createStep();
  const says = createMemo(() => SAYS[props.because](app, step()));
  return (
    <div class="pointer-events-none absolute inset-0 z-40 [container-type:size]">
      <div class="absolute top-(--rows) right-0 bottom-0 left-(--labels) flex items-center justify-center p-3 [@container(height<12rem)]:inset-0 [@container(height<12rem)]:p-0">
        <div class="pointer-events-auto flex max-h-full w-full max-w-80 flex-col items-center gap-4 overflow-y-auto rounded-lg bg-background/80 p-4 text-center wrap-anywhere backdrop-blur-sm short:w-auto short:max-w-168 short:flex-row short:text-left [@container(height<12rem)]:size-full! [@container(height<12rem)]:max-w-none! [@container(height<12rem)]:flex-col! [@container(height<12rem)]:bg-background [@container(height<12rem)]:p-2 [@container(height<12rem)]:text-center!">
          <div class="flex size-9 items-center justify-center rounded-md bg-secondary short:hidden [@container(height<21rem)]:hidden">
            <CalendarDays class="size-5" />
          </div>
          <div class="flex min-h-16 min-w-0 flex-col gap-1 overflow-y-auto short:self-stretch [@container(height<12rem)]:my-auto [@container(height<12rem)]:min-h-auto [@container(height<12rem)]:overflow-visible">
            <h2 class="text-base font-semibold">{says().title}</h2>
            <p class="text-sm text-muted-foreground">{says().text}</p>
          </div>
          <Show when={says().button}>
            {(button) => (
              <FirstButton
                look={button().look}
                class="w-full short:w-auto [@container(height<12rem)]:mb-auto"
                onClick={() => button().onClick()}
              >
                {button().name}
              </FirstButton>
            )}
          </Show>
        </div>
      </div>
    </div>
  );
}
