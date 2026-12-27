import { onCleanup } from "solid-js";

import { FirstButton } from "~/components/first/buttons";
import { CalendarDays } from "~/components/first/icons";
import { focusGrid } from "~/components/grid/focus-grid";
import { focusIsLost } from "~/lib/ohmtools/last-used";
import welcome from "~/lib/texts/welcome.json";
import { useApp } from "~/state/app";
import { textsOf } from "~/state/language";

const text = textsOf(welcome);

const COMES =
  "motion-safe:transition motion-safe:duration-500 starting:opacity-0";
const RISES = `${COMES} starting:translate-y-2`;

const MESSAGES = "section > ol";

export function Welcome() {
  const app = useApp();
  const { open, profiles } = app;
  /** Pressed again before its code is there, it is the same press. */
  let adding: Promise<void> | undefined;
  const addEmpty = async () => {
    // That it did not come is said by `state/missed.ts`.
    const parts = await import("./empty-timetable").catch(() => undefined);
    parts?.addEmptyTimetable(app);
  };
  // The button that was pressed goes along, or the message that brought the timetable back.
  onCleanup(() => {
    setTimeout(() => {
      if (focusIsLost() || document.activeElement!.closest(MESSAGES))
        focusGrid();
    });
  });
  return (
    <div class="flex flex-1 items-center justify-center p-4">
      <div class="flex w-full max-w-sm flex-col items-center gap-6 text-center">
        <div
          class={`${COMES} flex size-10 items-center justify-center rounded-md bg-red text-red-foreground starting:scale-75 starting:-rotate-12`}
        >
          <CalendarDays class="size-5" />
        </div>
        <div class={`${RISES} flex flex-col gap-2 delay-100`}>
          <h2 class="text-base font-semibold">{text("welcomeTitle")}</h2>
          <p class="text-sm text-muted-foreground">{text("welcomeText")}</p>
        </div>
        <div class={`${RISES} flex w-full flex-col gap-2 delay-200`}>
          <FirstButton
            look="default"
            onClick={() =>
              open.show({
                kind: "picker",
                about: { profile: profiles.open().name, isChange: true },
              })
            }
          >
            {text("welcomeCatalog")}
          </FirstButton>
          <FirstButton
            look="secondary"
            onClick={() => open.show({ kind: "import" })}
          >
            {text("welcomeImport")}
          </FirstButton>
          <FirstButton
            onClick={() => {
              adding ??= addEmpty().finally(() => (adding = undefined));
            }}
          >
            {text("welcomeEmpty")}
          </FirstButton>
        </div>
      </div>
    </div>
  );
}
